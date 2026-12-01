import { realpathSync } from "node:fs";
import { mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ConnectorClient } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConnectorTable } from "./connector/connector-table.ts";
import { shellChannelOf } from "./host-parts.ts";
import type { HostKeychain } from "./secrets/host-keychain.ts";
import { closeOpenedWorkspace } from "./server/opened-workspaces.ts";
import { FrameDecoder, FrameKind } from "./stdio/frame-codec.ts";
import type { HostConnection } from "./stdio/frame-stream.ts";

let scratch = "";
let workspace = "";

beforeEach(async () => {
  scratch = await mkdtemp(join(tmpdir(), "halonic-close-workspace-"));
  workspace = join(scratch, "acme");
  await mkdir(workspace);
});

afterEach(async () => {
  await rm(scratch, { recursive: true, force: true });
});

/** A connector that runs nothing and counts its closes. */
function idleConnector(): ConnectorClient & { closes: number } {
  return {
    id: "acme-notes",
    closes: 0,
    listTools: () => Promise.resolve([]),
    callTool: () => Promise.reject(new Error("Not called here.")),
    async close() {
      this.closes += 1;
    },
  };
}

/** The shell channel over `connectors`, as `--keychain-relay` makes it, with the folders it answered. */
function channelOver(
  workspaceRoots: string[],
  connectors: { closeWorkspace(workspace: string): Promise<readonly string[]> },
) {
  const secrets: HostConnection = { open: () => {}, receive: () => {}, close: () => {} };
  const keychain = { channel: secrets } as unknown as HostKeychain;
  const logged: string[] = [];
  const channel = shellChannelOf(
    keychain,
    workspaceRoots,
    undefined,
    (text) => logged.push(text),
    connectors,
  );
  if (channel === undefined) throw new Error("A keychain makes a channel.");
  const sent: Buffer[] = [];
  channel.open({ send: (frame) => sent.push(frame) });
  const notice = (op: string, folder: string) =>
    channel.receive({
      connection: 0,
      kind: FrameKind.data,
      bytes: Buffer.from(JSON.stringify({ op, folder })),
    });
  const noticed = () => new FrameDecoder().push(Buffer.concat(sent)).length;
  return { notice, noticed, logged };
}

/** Resolves once `check` holds, looking again after each turn of the event loop. */
async function eventually(check: () => boolean): Promise<void> {
  while (!check()) await new Promise((resolve) => setImmediate(resolve));
}

verifies("agent-host.opened-workspaces", () => {
  describe("the shell closes a folder it named", () => {
    it("closes the folder's connectors before it answers noticed", async () => {
      const roots: string[] = [];
      const table = new ConnectorTable();
      const shell = channelOver(roots, table);
      shell.notice("open_workspace", workspace);
      const connector = idleConnector();
      const id = table.add(connector, [], realpathSync(workspace)) ?? "";

      shell.notice("close_workspace", workspace);
      await eventually(() => shell.noticed() === 2);

      expect(table.get(id)).toBeUndefined();
      expect(connector.closes).toBe(1);
      expect(roots).toEqual([]);
    });

    it("logs a connector that fails to close, without its secret values, and still answers noticed", async () => {
      const roots: string[] = [];
      const table = new ConnectorTable();
      const shell = channelOver(roots, table);
      shell.notice("open_workspace", workspace);
      const stuck: ConnectorClient = {
        ...idleConnector(),
        close: () => Promise.reject(new Error("stuck holding acme-token-123")),
      };
      const id = table.add(stuck, ["acme-token-123"], realpathSync(workspace)) ?? "";

      shell.notice("close_workspace", workspace);
      await eventually(() => shell.noticed() === 2);

      const logged = shell.logged.join("");
      expect(logged).toContain("stuck holding [secret value]");
      expect(logged).not.toContain("acme-token-123");
      expect(table.get(id)).toBeUndefined();
      expect(roots).toEqual([]);
    });
  });

  describe("closeOpenedWorkspace", () => {
    it("takes out the folder a link names, by its real path", async () => {
      const real = realpathSync(workspace);
      const link = join(scratch, "acme-link");
      // A junction, so Windows makes it without the right to make links.
      await symlink(workspace, link, "junction");
      const roots = [real];

      expect(closeOpenedWorkspace(roots, new Set([real]), link)).toBe(real);
      expect(roots).toEqual([]);
    });

    it("takes out a folder already removed, by the path as named", async () => {
      const real = realpathSync(workspace);
      await rm(workspace, { recursive: true });
      const roots = [real];

      expect(closeOpenedWorkspace(roots, new Set([real]), real)).toBe(real);
      expect(roots).toEqual([]);
    });

    it("leaves a folder the shell's notices didn't add", async () => {
      const real = realpathSync(workspace);
      const roots = [real];

      expect(closeOpenedWorkspace(roots, new Set(), workspace)).toBeUndefined();
      expect(roots).toEqual([real]);
    });
  });
});
