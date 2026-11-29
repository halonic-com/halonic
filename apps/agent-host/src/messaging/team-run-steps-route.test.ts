import { AgentHostActivity } from "@halonicjs/adapter-agent-host-client";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it } from "vitest";
import { acme, type Desktop, startDesktop, testKey } from "./desktop-messaging.test-helper.ts";

let desktop: Desktop | undefined;

afterEach(async () => {
  await desktop?.close();
  desktop = undefined;
});

/** The desktop with `halonic` connected, as Studio connects it. */
async function connected(): Promise<Desktop> {
  desktop = await startDesktop();
  await desktop.paperclipKey.handOver({
    workspace: desktop.workspace,
    connection: "halonic",
    key: testKey,
    ...acme,
  });
  return desktop;
}

const at = "2026-11-24T13:55:00.000Z";
const output = "acme-made-up-output-line";
const uuid = "00000000-0000-4000-8000-000000000001";
const query = { source: "paperclip:halonic", run: `paperclip:halonic:run:${uuid}` };

/** One stored log line around ACPX records. */
function logLine(...records: readonly object[]): string {
  const chunk = records.map((record) => JSON.stringify(record)).join("\n");
  return `${JSON.stringify({ ts: at, stream: "stdout", chunk, seq: 1 })}\n`;
}

/** A run that ran `pnpm test`, whose completed record carries output no screen may see. */
const log =
  logLine({ type: "acpx.tool_call", tag: "tool_call", toolCallId: "c1", name: "Terminal" }) +
  logLine({
    type: "acpx.tool_call",
    tag: "tool_call_update",
    toolCallId: "c1",
    name: "pnpm test",
  }) +
  logLine({
    type: "acpx.tool_call",
    tag: "tool_call_update",
    toolCallId: "c1",
    name: "Terminal",
    status: "completed",
    text: `tool call (completed): ${output}`,
  });

/** Serves the run in `owner`'s company with {@link log} as its whole log. */
function serveRun(on: Desktop, owner = acme.company): void {
  on.paperclip.served[`/api/heartbeat-runs/${uuid}`] = {
    id: uuid,
    companyId: owner,
    agentId: "agent-ada",
  };
  on.paperclip.served[`/api/heartbeat-runs/${uuid}/log`] = {
    runId: uuid,
    store: "local_file",
    logRef: "acme.ndjson",
    content: log,
  };
}

verifies("agent-host.team-run-steps-route", () => {
  describe("POST /v1/messaging/run-steps", () => {
    it("gives a run's command without its output, and keeps it in no file", async () => {
      const on = await connected();
      serveRun(on);

      const steps = await new AgentHostActivity(on.transport, on.workspace).runSteps(query);

      expect(steps).toMatchObject({
        ...query,
        readable: true,
        steps: [{ kind: "command", command: [{ text: "pnpm test" }] }],
      });
      expect(on.answers.join("\n")).not.toContain(output);
      const files = [...(await on.filesIn(on.profile)).values()].join("\n");
      expect(files).not.toContain("pnpm test");
    });

    it("answers no steps for a run in another company", async () => {
      const on = await connected();
      serveRun(on, "other-company");

      const steps = await new AgentHostActivity(on.transport, on.workspace).runSteps(query);

      expect(steps).toBeUndefined();
      expect(on.paperclip.seen.some((seen) => seen.url.includes("/log"))).toBe(false);
    });

    it("refuses a field it doesn't know, asking nobody", async () => {
      const on = await connected();
      const before = on.paperclip.seen.length;

      const answer = await on.transport.request("POST /v1/messaging/run-steps", {
        workspace: on.workspace,
        ...query,
        log: true,
      });

      expect(answer.status).toBe(400);
      expect(on.paperclip.seen.length).toBe(before);
    });

    it("answers 502 with no detail when Paperclip can't be reached, and logs why", async () => {
      const on = await connected();
      on.paperclip.offline = true;

      const answer = await on.transport.request("POST /v1/messaging/run-steps", {
        workspace: on.workspace,
        ...query,
      });

      expect(answer).toMatchObject({ status: 502, body: { error: { kind: "messaging_failed" } } });
      expect(on.logged.join("")).toContain("/v1/messaging/run-steps");
    });
  });
});
