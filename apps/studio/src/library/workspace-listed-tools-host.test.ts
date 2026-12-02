import { webCryptoDigest } from "@halonicjs/adapter-fs-tauri";
import {
  ManualClock,
  MemoryDefinitionStore,
  MemoryFolderReader,
  MemorySecrets,
  MemoryTokenStore,
  MemoryToolApprovalStore,
} from "@halonicjs/adapter-memory";
import type { ConnectorFactoryContext, ToolApprovalStore } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import type { HostLocationOf } from "../connect/host-workspace.ts";
import { studioListedToolApproval } from "../connect/studio-run-connectors.ts";
import type { WorkspaceTrust } from "../studio/workspace-trust.ts";
import { WorkspaceListedTools } from "./workspace-listed-tools.ts";

/**
 * A workspace on a Windows drive, apart from the path, so no line reads as a path on one machine.
 */
const windowsLocation = `${"D:"}\\Work\\Acme demo`;
const hostLocation = "/mnt/halonic/acme-demo";
const grant = { location: windowsLocation, fingerprint: "hfp1:made-up" };

/**
 * The agent host's approvals, which answer only for a folder it serves, as its routes answer
 * `unknown_workspace` for any other.
 */
function servedOnly(store: ToolApprovalStore, served: string): ToolApprovalStore {
  const at = (location: string) => {
    if (location !== served) throw new Error(`the host serves no folder ${location}`);
  };
  return {
    get: async (key) => {
      at(key.location);
      return await store.get(key);
    },
    approve: async (approval) => {
      at(approval.location);
      await store.approve(approval);
    },
    revoke: async (key) => {
      at(key.location);
      await store.revoke(key);
    },
    list: async (location, source) => {
      at(location);
      return await store.list(location, source);
    },
    noteWaiting: async (key, version) => {
      at(key.location);
      return await store.noteWaiting(key, version);
    },
    forgetWaitingExcept: async (location, source, names) => {
      at(location);
      await store.forgetWaitingExcept(location, source, names);
    },
  };
}

/** The Library's listing of Acme's `notes` connector, with the `coder` agent's folder on disk. */
function listingOf(hostLocationOf: HostLocationOf, served: string) {
  const started: ConnectorFactoryContext[] = [];
  const approvals = new MemoryToolApprovalStore();
  const folder = new MemoryFolderReader(windowsLocation);
  folder.putFile("files/agents/coder/notes.md", "");
  const listing = new WorkspaceListedTools({
    definitions: new MemoryDefinitionStore({
      "workspace.yaml": "id: acme\nname: Acme\n",
      "hubs/support/hub.yaml": "id: support\nname: Support\n",
      "hubs/support/agents/coder.agent.yaml": "id: coder\nname: Coder\nharness: claude-code\n",
      "library/connectors/notes.connector.yaml":
        "name: Notes\ntransport:\n  stdio:\n    command: acme-notes-server\n",
    }),
    folder,
    hostLocationOf,
    trust: {
      checkLoaded: async () => ({ status: "trusted", grant }),
    } as unknown as Pick<WorkspaceTrust, "checkLoaded">,
    approvals: servedOnly(approvals, served),
    digest: webCryptoDigest,
    clock: new ManualClock(),
    secrets: new MemorySecrets(),
    tokens: new MemoryTokenStore(),
    http: { fetch: () => Promise.reject(new Error("This test reaches no server.")) },
    listTools: async (_config, context) => {
      started.push(context);
      return [{ name: "read_note", description: "Reads one note.", parameters: {} }];
    },
  });
  return { listing, started, approvals };
}

verifies("studio.host-workspace-location", () => {
  it("lists a Windows workspace's connector under the host's path, and keeps the approvals there", async () => {
    const { listing, started, approvals } = listingOf(
      async (location) => (location === windowsLocation ? hostLocation : null),
      hostLocation,
    );

    const [row] = (await listing.review("notes")).toReview;
    await listing.approve("notes", [{ name: "read_note", fingerprint: row?.fingerprint ?? "" }]);

    expect(started[0]).toMatchObject({
      workspaceRoot: hostLocation,
      workingFolders: [`${hostLocation}/files/agents/coder`],
      trust: { ...grant, location: hostLocation },
    });
    expect(await approvals.list(hostLocation, "notes")).toHaveLength(1);
    await listing.removeApproval("notes", "read_note");
    expect(await approvals.list(hostLocation, "notes")).toHaveLength(0);
  });

  it("checks a run's listed tools against the approvals at the host's path", async () => {
    const approval = await studioListedToolApproval({
      definitions: new MemoryDefinitionStore({}),
      folder: { locationOf: async () => windowsLocation },
      hostLocationOf: async () => hostLocation,
      approvals: new MemoryToolApprovalStore(),
      digest: webCryptoDigest,
      clock: new ManualClock(),
      reportWaiting: () => undefined,
    });

    expect(approval).toMatchObject({ location: hostLocation });
  });

  it("lists a connector at the workspace's own location when the host is beside the shell", async () => {
    const { listing, started } = listingOf(async () => null, windowsLocation);

    await listing.review("notes");

    expect(started[0]).toMatchObject({
      workspaceRoot: windowsLocation,
      workingFolders: [`${windowsLocation}/files/agents/coder`],
      trust: grant,
    });
  });
});
