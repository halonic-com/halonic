import { webCryptoDigest } from "@halonicjs/adapter-fs-tauri";
import {
  ManualClock,
  MemoryDefinitionStore,
  MemoryFolderReader,
  MemorySecrets,
  MemoryTokenStore,
  MemoryToolApprovalStore,
} from "@halonicjs/adapter-memory";
import type { ConnectorFactoryContext } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import type { HostLocationOf } from "../connect/host-workspace.ts";
import type { WorkspaceTrust } from "../studio/workspace-trust.ts";
import { WorkspaceListedTools } from "./workspace-listed-tools.ts";

/** A workspace on a Windows drive, apart from the path, so no line reads as a path on one machine. */
const windowsLocation = `${"D:"}\\Work\\Acme demo`;
const hostLocation = "/mnt/halonic/acme-demo";
const grant = { location: windowsLocation, fingerprint: "hfp1:made-up" };

/** The Library's listing of Acme's `notes` connector, with the `coder` agent's folder on disk. */
function listingOf(hostLocationOf: HostLocationOf) {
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
    approvals,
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
  it("lists a Windows workspace's connector under the host's path, and keeps the approvals at its own location", async () => {
    const { listing, started, approvals } = listingOf(async (location) =>
      location === windowsLocation ? hostLocation : null,
    );

    const [row] = (await listing.review("notes")).toReview;
    await listing.approve("notes", [{ name: "read_note", fingerprint: row?.fingerprint ?? "" }]);

    expect(started[0]).toMatchObject({
      workspaceRoot: hostLocation,
      workingFolders: [`${hostLocation}/files/agents/coder`],
      trust: { ...grant, location: hostLocation },
    });
    expect(await approvals.list(windowsLocation, "notes")).toHaveLength(1);
  });

  it("lists a connector at the workspace's own location when the host is beside the shell", async () => {
    const { listing, started } = listingOf(async () => null);

    await listing.review("notes");

    expect(started[0]).toMatchObject({
      workspaceRoot: windowsLocation,
      workingFolders: [`${windowsLocation}/files/agents/coder`],
      trust: grant,
    });
  });
});
