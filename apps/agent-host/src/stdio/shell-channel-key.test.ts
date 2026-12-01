import { generateKeyPairSync } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it } from "vitest";
import { confirmerKeyRegistration } from "../approvals/host-approvals.ts";
import { type Frame, FrameDecoder, FrameKind } from "./frame-codec.ts";
import type { HostConnection } from "./frame-stream.ts";
import { ShellChannel } from "./shell-channel.ts";

const folders: string[] = [];

afterEach(async () => {
  await Promise.all(
    folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })),
  );
});

/** A secrets channel that keeps what reaches it. */
function recordingSecrets(): HostConnection & { received: string[] } {
  const received: string[] = [];
  return {
    received,
    open: () => {},
    receive: (frame) => received.push(frame.bytes.toString("utf8")),
    close: () => {},
  };
}

function dataFrame(value: unknown): Frame {
  return { connection: 0, kind: FrameKind.data, bytes: Buffer.from(JSON.stringify(value)) };
}

function publicKeyOf(): string {
  const { publicKey } = generateKeyPairSync("ed25519");
  // A JWK's `x` is the raw Ed25519 public key in base64url, the form the channel takes.
  const { x } = publicKey.export({ format: "jwk" });
  if (x === undefined) throw new Error("the key has no public part");
  return x;
}

/** A channel over a fresh profile, and the answers it has sent so far. */
async function channelOverProfile(): Promise<{
  channel: ShellChannel;
  secrets: { received: string[] };
  answers: () => unknown[];
  logged: string[];
}> {
  const profile = await mkdtemp(join(tmpdir(), "acme-profile-"));
  folders.push(profile);
  const sent: Buffer[] = [];
  const logged: string[] = [];
  const secrets = recordingSecrets();
  const channel = new ShellChannel(
    secrets,
    () => {},
    async () => {},
    confirmerKeyRegistration(profile, (text) => logged.push(text)),
  );
  channel.open({ send: (frame) => sent.push(frame) });
  return {
    channel,
    secrets,
    logged,
    answers: () =>
      new FrameDecoder()
        .push(Buffer.concat(sent))
        .map((frame) => JSON.parse(frame.bytes.toString("utf8"))),
  };
}

async function settled(answers: () => unknown[], count: number): Promise<unknown[]> {
  // The key is written to disk before the answer goes; wait on that real file work.
  await expect.poll(() => answers().length).toBe(count);
  return answers();
}

verifies("agent-host.approval-desk-gate", () => {
  describe("ShellChannel confirmer key", () => {
    it("keeps the first key from the shell and answers a second one with taken", async () => {
      const { channel, answers } = await channelOverProfile();

      channel.receive(dataFrame({ op: "confirmer_key", publicKey: publicKeyOf() }));
      await settled(answers, 1);
      channel.receive(dataFrame({ op: "confirmer_key", publicKey: publicKeyOf() }));

      expect(await settled(answers, 2)).toEqual([
        { op: "confirmer_key", result: "registered" },
        { op: "confirmer_key", result: "taken" },
      ]);
    });

    it("refuses and logs a value that isn't a key", async () => {
      const { channel, answers, logged } = await channelOverProfile();

      channel.receive(dataFrame({ op: "confirmer_key", publicKey: "not-a-key" }));

      expect(await settled(answers, 1)).toEqual([{ op: "confirmer_key", result: "refused" }]);
      expect(logged.join("")).toContain("The confirmer key wasn't kept");
    });

    it("refuses every key on a channel without a profile", async () => {
      const sent: Buffer[] = [];
      const channel = new ShellChannel(
        recordingSecrets(),
        () => {},
        async () => {},
      );
      channel.open({ send: (frame) => sent.push(frame) });

      channel.receive(dataFrame({ op: "confirmer_key", publicKey: publicKeyOf() }));

      await expect.poll(() => sent.length).toBe(1);
      const [answer] = new FrameDecoder().push(Buffer.concat(sent));
      expect(JSON.parse(answer?.bytes.toString("utf8") ?? "")).toEqual({
        op: "confirmer_key",
        result: "refused",
      });
    });

    it("passes a key notice with extra fields to the secrets channel, which judges it", async () => {
      const { channel, secrets, answers } = await channelOverProfile();

      channel.receive(dataFrame({ op: "confirmer_key", publicKey: "x", extra: 1 }));

      expect(secrets.received).toHaveLength(1);
      expect(answers()).toEqual([]);
    });
  });
});
