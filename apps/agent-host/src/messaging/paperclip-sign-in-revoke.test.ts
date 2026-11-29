import { join } from "node:path";
import { ManualClock, MemoryScheduler } from "@halonicjs/adapter-memory";
import { serverPairingSecretName } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HostKeyStore } from "../paperclip/host-key-store.ts";
import { PaperclipSignIn } from "../paperclip/paperclip-sign-in.ts";
import { FakeSignInCalls } from "../paperclip/sign-in-calls.test-helper.ts";
import type { ChallengeRequest, CreatedChallenge } from "../paperclip/sign-in-calls.ts";
import {
  readConnectionFile,
  removeConnectionFile,
  writeConnectionFile,
} from "./connection-file.ts";
import { acme, type Desktop, startDesktop, testKey } from "./desktop-messaging.test-helper.ts";
import { WorkspaceMessaging } from "./workspace-messaging.ts";

// A second fake key only these tests use: the one a later sign-in stores.
const secondKey = "pcp_board_second-fake-key-for-tests-only";
const revokeUrl = `${acme.address}/api/cli-auth/revoke-current`;

let desktop: Desktop | undefined;

afterEach(async () => {
  vi.restoreAllMocks();
  await desktop?.close();
  desktop = undefined;
});

/** Paperclip's sign-in calls in memory, handing out `key` for the person in Acme's company. */
class AcmeSignInCalls extends FakeSignInCalls {
  key = testKey;

  override async createChallenge(request: ChallengeRequest): Promise<CreatedChallenge> {
    return { ...(await super.createChallenge(request)), boardApiToken: this.key };
  }
}

/** The host's Paperclip sign-in over the desktop's key memory, wired as `hostSignIn` wires it. */
function hostSignIn(on: Desktop) {
  const calls = new AcmeSignInCalls();
  calls.owner = { userId: "user-ada", companyIds: [acme.company] };
  const clock = new ManualClock();
  const scheduler = new MemoryScheduler(
    { onTimer: async () => undefined, onTick: async () => undefined },
    clock,
  );
  const keyStore = new HostKeyStore({
    keep: (entry, signInId) =>
      on.keys.replace(
        { workspace: entry.workspace, connection: entry.name },
        { key: entry.key, address: entry.address, company: entry.companyId, signInId },
      ),
    connect: async (workspace, name) => {
      await (await on.messaging.of(workspace))?.connect(name);
    },
    readConnection: readConnectionFile,
    writeConnection: writeConnectionFile,
    forget: async () => undefined,
    removeConnection: removeConnectionFile,
  });
  const flow = new PaperclipSignIn({ callsFor: () => calls, keyStore, scheduler, clock });
  return { calls, flow };
}

/**
 * Signs in for `halonic` with `key`: the board approves, the shell keeps the key and confirms.
 * Answers the sign-in's ID.
 */
async function signedIn(on: Desktop, key: string, workspace = on.workspace): Promise<string> {
  const { calls, flow } = hostSignIn(on);
  calls.key = key;
  const connection = { address: acme.address, companyId: acme.company, workspace, name: "halonic" };
  const { signInId } = await flow.start(connection);
  calls.statuses = ["approved"];
  expect(await flow.poll(signInId)).toMatchObject({ status: "connected" });
  expect(await flow.confirm(signInId)).toBe(true);
  return signInId;
}

function revoke(on: Desktop, signInId: string, workspace = on.workspace) {
  // The shell's call: the page reaches the route once the shell lets it through (HAL-20471).
  return on.shell("POST /v1/paperclip/sign-in/revoke", {
    workspace,
    connection: "halonic",
    signInId,
  });
}

/** The revoke requests Paperclip got, by the key each one carried. */
function revokesSeen(on: Desktop): (string | null)[] {
  return on.paperclip.seen
    .filter((request) => request.url === revokeUrl)
    .map((request) => request.authorization);
}

verifies("agent-host.paperclip-sign-in-revoke", () => {
  describe("POST /v1/paperclip/sign-in/revoke", () => {
    it("revokes and forgets the key the named sign-in made", async () => {
      desktop = await startDesktop();
      const on = desktop;
      const first = await signedIn(on, testKey);

      const answer = await revoke(on, first);

      expect(answer).toMatchObject({ status: 200, body: { outcome: "revoked" } });
      expect(revokesSeen(on)).toEqual([`Bearer ${testKey}`]);
      expect(on.keys.has({ workspace: on.workspace, connection: "halonic" })).toBe(false);
    });

    it("refuses when a later sign-in's key is held: that key stays, and nothing is sent", async () => {
      desktop = await startDesktop();
      const on = desktop;
      const first = await signedIn(on, testKey);
      const second = await signedIn(on, secondKey);

      const answer = await revoke(on, first);

      expect(answer).toMatchObject({ status: 200, body: { outcome: "key-changed" } });
      expect(revokesSeen(on)).toEqual([]);
      expect(
        on.keys.withdraw({ workspace: on.workspace, connection: "halonic" }, second),
      ).toBeDefined();
    });

    it("answers the same for another workspace's key and for none, and leaves that key alone", async () => {
      desktop = await startDesktop();
      const on = desktop;
      const first = await signedIn(on, testKey, on.otherWorkspace);

      const elsewhere = await revoke(on, first);
      const unknown = await revoke(on, "sign-in-nobody-made", on.otherWorkspace);

      expect(elsewhere.body).toEqual({ outcome: "key-changed" });
      expect(unknown.body).toEqual(elsewhere.body);
      expect(revokesSeen(on)).toEqual([]);
      expect(on.keys.has({ workspace: on.otherWorkspace, connection: "halonic" })).toBe(true);
    });

    it("keeps the key a sign-in stores while Paperclip is asked, and sends only the revoked one", async () => {
      desktop = await startDesktop();
      const on = desktop;
      const first = await signedIn(on, testKey);
      let release = () => {};
      const arrived = new Promise<void>((resolve) => {
        on.paperclip.hold = {
          path: "/api/cli-auth/revoke-current",
          arrived: resolve,
          until: new Promise<void>((done) => {
            release = done;
          }),
        };
      });

      const answer = revoke(on, first);
      await arrived;
      const second = await signedIn(on, secondKey);
      release();

      expect(await answer).toMatchObject({ status: 200, body: { outcome: "revoked" } });
      expect(revokesSeen(on)).toEqual([`Bearer ${testKey}`]);
      expect(
        on.keys.withdraw({ workspace: on.workspace, connection: "halonic" }, second),
      ).toBeDefined();
    });

    it("says the key wasn't revoked when Paperclip can't be reached, and still forgets it", async () => {
      desktop = await startDesktop();
      const on = desktop;
      const first = await signedIn(on, testKey);
      on.paperclip.offline = true;

      const answer = await revoke(on, first);

      expect(answer).toMatchObject({ status: 200, body: { outcome: "not-revoked" } });
      expect(on.keys.has({ workspace: on.workspace, connection: "halonic" })).toBe(false);
    });

    it("forgets the same key in every other workspace and deletes the cache, as Disconnect does", async () => {
      desktop = await startDesktop();
      const on = desktop;
      const first = await signedIn(on, testKey);
      await signedIn(on, testKey, on.otherWorkspace);
      await on.studio.listAgents();
      await on.otherStudio.listAgents();
      expect((await on.filesIn(cacheRootOf(on))).size).toBeGreaterThan(0);

      const answer = await revoke(on, first);

      expect(answer).toMatchObject({ status: 200, body: { outcome: "revoked" } });
      for (const workspace of [on.workspace, on.otherWorkspace]) {
        expect(on.keys.has({ workspace, connection: "halonic" })).toBe(false);
      }
      expect([...(await on.filesIn(cacheRootOf(on))).keys()]).toEqual([]);
    });

    it("answers 502 while Paperclip is still asked when the cache can't be deleted", async () => {
      desktop = await startDesktop();
      const on = desktop;
      const first = await signedIn(on, testKey);
      // As a cache file another process holds open: Windows refuses the delete with EBUSY.
      vi.spyOn(WorkspaceMessaging.prototype, "drop").mockRejectedValue(
        Object.assign(new Error("EBUSY: resource busy or locked"), { code: "EBUSY" }),
      );
      let release = () => {};
      on.paperclip.hold = {
        path: "/api/cli-auth/revoke-current",
        arrived: () => undefined,
        until: new Promise<void>((done) => {
          release = done;
        }),
      };

      // Paperclip hasn't answered: the failed delete is handled now, not after the wait.
      const answer = await revoke(on, first);
      release();

      expect(answer).toMatchObject({ status: 502, body: { error: { kind: "messaging_failed" } } });
      expect(on.keys.has({ workspace: on.workspace, connection: "halonic" })).toBe(false);
    });

    it("answers 409 server_engine while the workspace's engine is a server, and sends nothing", async () => {
      desktop = await startDesktop();
      const on = desktop;
      const { key } = await on.setting.read(on.workspace);
      await on.keychain.set(serverPairingSecretName(key), on.server.token);
      await on.setting.useServer(on.workspace, on.server.address);

      const answer = await revoke(on, "sign-in-acme");

      expect(answer).toMatchObject({ status: 409, body: { error: { kind: "server_engine" } } });
      expect(on.paperclip.seen).toEqual([]);
    });
  });
});

/** The profile's messaging cache folder, every workspace's cache under it. */
function cacheRootOf(on: Desktop): string {
  return join(on.profile, "agent-messaging-cache");
}
