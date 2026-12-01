import {
  type AgentHostAnswer,
  AgentHostError,
  AgentHostToolApprovalStore,
  type AgentHostTransport,
} from "@halonicjs/adapter-agent-host-client";
import { webCryptoDigest } from "@halonicjs/adapter-fs-tauri";
import {
  ManualClock,
  MemoryDefinitionStore,
  MemoryFolderReader,
  MemorySecrets,
  MemoryTokenStore,
} from "@halonicjs/adapter-memory";
import type { ConnectorTool, ToolApproval, WaitingVersion } from "@halonicjs/ports";
import { RefusalsFeed } from "@halonicjs/studio-feature-library/api";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import type { WorkspaceTrust } from "../studio/workspace-trust.ts";
import { hostWaitingOf } from "./host-waiting.ts";
import { WorkspaceConnectorStatus } from "./workspace-connector-status.ts";
import { WorkspaceListedTools } from "./workspace-listed-tools.ts";

const location = "memory:folder";
const grant = { location, fingerprint: "hfp1:made-up" };
const noted: WaitingVersion = {
  fingerprint: `htl1:${"a".repeat(64)}`,
  firstSeenAt: "2026-11-30T09:00:00.000Z",
};

const readNote: ConnectorTool = {
  name: "read_note",
  description: "Reads one note.",
  parameters: { type: "object" },
};

/**
 * Acme's agent host as the approval routes answer: it keeps the approvals and what waits, and a
 * tool comes off the waiting list once it is approved or a listing of `notes` no longer has it, as
 * the profile's files do.
 */
function acmeHost(waiting: string[] = []) {
  const approvals = new Map<string, ToolApproval>();
  const left = new Set(waiting);
  const answers: Record<string, (body: Record<string, unknown>) => AgentHostAnswer> = {
    "POST /v1/tool-approvals/get": (body) => ({
      status: 200,
      body: { approval: approvals.get(String(body["name"])) ?? null },
    }),
    "POST /v1/tool-approvals/list": () => ({
      status: 200,
      body: { approvals: [...approvals.values()] },
    }),
    "POST /v1/tool-approvals/approve": (body) => {
      const approval = body["approval"] as ToolApproval;
      approvals.set(approval.name, approval);
      left.delete(approval.name);
      return { status: 200, body: {} };
    },
    "POST /v1/tool-approvals/note-waiting": (body) => {
      left.add(String(body["name"]));
      return { status: 200, body: { versions: [body["version"]] } };
    },
    // Every tool here is the `notes` connector's, so the listing's names are all that stay.
    "POST /v1/tool-approvals/forget-waiting": (body) => {
      const listed = new Set(body["listedNames"] as string[]);
      for (const name of left) if (!listed.has(name)) left.delete(name);
      return { status: 200, body: {} };
    },
    "POST /v1/tool-approvals/waiting": () => ({
      status: 200,
      body: { tools: [...left].sort().map((name) => ({ name, versions: [noted] })) },
    }),
  };
  const transport = {
    request: async (route: string, body: Record<string, unknown>) => {
      const answer = answers[route];
      if (answer === undefined) throw new Error(`This test's host doesn't serve ${route}.`);
      return answer(body);
    },
  } as unknown as AgentHostTransport;
  return { transport, approvals };
}

/** A window that opens now on Acme's `notes` connector, with a Library list that heard nothing yet. */
function lateWindow(transport: AgentHostTransport, refusals = new RefusalsFeed()) {
  const approvals = new AgentHostToolApprovalStore(transport);
  const definitions = new MemoryDefinitionStore({
    "workspace.yaml": "id: acme\nname: Acme\n",
    "library/connectors/notes.connector.yaml":
      "name: Notes\ntransport:\n  stdio:\n    command: acme-notes-server\n",
  });
  const trust = {
    checkLoaded: async () => ({ status: "trusted", grant }),
  } as unknown as Pick<WorkspaceTrust, "checkLoaded">;
  const listedTools = new WorkspaceListedTools({
    definitions,
    folder: new MemoryFolderReader(location),
    hostLocationOf: async () => null,
    trust,
    approvals,
    digest: webCryptoDigest,
    clock: new ManualClock(),
    secrets: new MemorySecrets(),
    tokens: new MemoryTokenStore(),
    http: { fetch: () => Promise.reject(new Error("This test reaches no server.")) },
    listTools: async () => [readNote],
    onApproved: refusals.dropWaiting,
  });
  const hostErrors: unknown[] = [];
  const status = new WorkspaceConnectorStatus({
    definitions,
    refusals,
    google: { list: async () => [], subscribe: () => () => {} },
    hostWaiting: hostWaitingOf(approvals, location, async () => null),
    onHostWaitingError: (error) => hostErrors.push(error),
    onToolsChanged: (tell) => listedTools.subscribe(tell),
  });
  return { status, listedTools, hostErrors };
}

verifies("studio.library-host-waiting", () => {
  it("lists a tool a run noted before the window opened, and lets the person approve it", async () => {
    const host = acmeHost();
    // The run's own client noted it, before this window opened.
    const run = new AgentHostToolApprovalStore(host.transport);
    await run.noteWaiting({ location, source: "notes", name: "read_note" }, noted);
    const { status, listedTools } = lateWindow(host.transport);
    let told = 0;
    const stop = status.subscribe(() => {
      told += 1;
    });

    expect(await status.waiting("notes")).toEqual([{ source: "notes", name: "read_note" }]);

    const review = await listedTools.review("notes");
    const row = review.toReview.find((tool) => tool.name === "read_note");
    expect(row?.state).toBe("not_approved");
    await listedTools.approve("notes", [
      { name: "read_note", fingerprint: row?.fingerprint ?? "" },
    ]);

    expect(told).toBe(1);
    expect(await status.waiting("notes")).toEqual([]);
    expect(host.approvals.get("read_note")?.source).toBe("notes");
    stop();
  });

  it("approves nothing by listing it: the tool stays off until the person approves it", async () => {
    const host = acmeHost(["read_note"]);
    const { status } = lateWindow(host.transport);

    await status.waiting("notes");

    expect(host.approvals.size).toBe(0);
  });

  it("lists a tool once when this window's chat and the host both say it waits", async () => {
    const refusals = new RefusalsFeed();
    refusals.recordWaiting([
      { source: "notes", name: "read_note" },
      { source: "notes", name: "archive_note" },
    ]);
    const { status } = lateWindow(acmeHost(["read_note", "tag_note"]).transport, refusals);

    expect(await status.waiting("notes")).toEqual([
      { source: "notes", name: "read_note" },
      { source: "notes", name: "archive_note" },
      { source: "notes", name: "tag_note" },
    ]);
  });

  it("lists what this window left waiting and reports the error when the host refuses the waiting query", async () => {
    const refusing = {
      request: async () => ({
        status: 500,
        body: { error: { kind: "approvals_failed", message: "Couldn't read." } },
      }),
    } as unknown as AgentHostTransport;
    const refusals = new RefusalsFeed();
    refusals.recordWaiting([{ source: "notes", name: "archive_note" }]);
    const { status, hostErrors } = lateWindow(refusing, refusals);

    expect(await status.waiting("notes")).toEqual([{ source: "notes", name: "archive_note" }]);
    expect(hostErrors).toHaveLength(1);
    expect(hostErrors[0]).toMatchObject({ constructor: AgentHostError, kind: "approvals_failed" });
  });
});
