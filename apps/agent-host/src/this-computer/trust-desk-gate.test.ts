import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { approvalSignedText } from "@halonicjs/app";
import type { InstructionTrustRecord, TrustRecord } from "@halonicjs/ports";
import type { ProfileFolder, ProfilePlatform } from "@halonicjs/profile";
import { encodeBase64url } from "@halonicjs/std";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type HostApprovalDesk, startHostApprovalDesk } from "../approvals/host-approval-desk.ts";
import { TrustDeskGate } from "./trust-desk-gate.ts";

const hostId = "acme-host";
const sha = (char: string) => `sha256:${char.repeat(64)}`;

const folderRecord: TrustRecord = {
  location: "/work/acme",
  fingerprint: sha("a"),
  content: "{}",
  grantedAt: "2026-11-30T10:00:00.000Z",
} as TrustRecord;
const instructionRecord: InstructionTrustRecord = {
  location: "/work/acme",
  agent: "hub/ada",
  pin: { digest: sha("b"), files: { "AGENTS.md": sha("c") } },
  grantedAt: "2026-11-30T10:00:00.000Z",
};

/** An Ed25519 key pair, as `generateKey` gives it. */
type KeyPair = { privateKey: CryptoKey; publicKey: CryptoKey };

let root: string;
let host: HostApprovalDesk;
let confirmer: KeyPair;
const grant = vi.fn(async () => {});
const save = vi.fn(async () => {});
const get = vi.fn<() => Promise<InstructionTrustRecord | null>>(async () => null);
const log = vi.fn();
/** Wake-ups the desk asked for; a test fires them instead of waiting on a clock. */
let timers: Array<() => void>;

beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), "halonic-trust-gate-")));
  const profile: ProfileFolder = {
    platform: process.platform as ProfilePlatform,
    root: join(root, "profile"),
  };
  timers = [];
  host = await startHostApprovalDesk(
    profile,
    hostId,
    () => {},
    (callback) => {
      timers.push(callback);
      return () => {};
    },
  );
  confirmer = (await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"])) as KeyPair;
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", confirmer.publicKey));
  await host.keys.register(encodeBase64url(raw));
  grant.mockClear();
  save.mockClear();
  get.mockReset();
  get.mockResolvedValue(null);
  log.mockClear();
});

afterEach(async () => {
  vi.useRealTimers();
  await host.close();
  await rm(root, { recursive: true, force: true });
});

function gate() {
  return new TrustDeskGate({
    desk: host.desk,
    waitMs: 60_000,
    trustStore: { grant },
    instructionTrust: { get, save },
    log,
  });
}

/** Resolves with the next approval the desk publishes. */
function nextApproval() {
  return new Promise<{ id: string; digest: string; question: string; kind: string }>((resolve) => {
    const off = host.desk.events.on("approval.requested", (approval) => {
      off();
      resolve(approval);
    });
  });
}

async function answer(approval: { id: string; digest: string }, said: "yes" | "no") {
  const text = new TextEncoder().encode(
    approvalSignedText(hostId, approval.id, approval.digest, said),
  );
  const signature = new Uint8Array(await crypto.subtle.sign("Ed25519", confirmer.privateKey, text));
  return host.desk.answer({
    id: approval.id,
    digest: approval.digest,
    answer: said,
    host: hostId,
    signature: encodeBase64url(signature),
  });
}

verifies("agent-host.trust-desk-gate", () => {
  it("saves folder trust only after a signed yes, asking the rules' not-picked question", async () => {
    const asked = nextApproval();
    const outcome = gate().grantFolder({
      record: folderRecord,
      folder: "/work/acme",
      place: "apart",
    });
    const approval = await asked;
    expect(approval.kind).toBe("folder-trust");
    expect(approval.question).toContain("a folder you didn't pick yourself");
    expect(grant).not.toHaveBeenCalled();

    await answer(approval, "yes");

    expect(await outcome).toEqual({ kind: "saved" });
    expect(grant).toHaveBeenCalledWith(folderRecord);
  });

  it("saves no instruction trust on a signed no", async () => {
    const asked = nextApproval();
    const outcome = gate().grantInstructions(instructionRecord);
    const approval = await asked;
    expect(approval.kind).toBe("instruction-trust");

    await answer(approval, "no");

    expect(await outcome).toEqual({ kind: "not_approved", outcome: "declined" });
    expect(save).not.toHaveBeenCalled();
  });

  it("saves no instruction trust when nobody answers before the deadline", async () => {
    const asked = nextApproval();
    const outcome = gate().grantInstructions(instructionRecord);
    await asked;
    // The desk's deadline is checked against the clock, so move it past the wait.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 61_000);
    for (const fire of timers.splice(0)) fire();
    expect(await outcome).toEqual({ kind: "not_approved", outcome: "declined" });
    expect(save).not.toHaveBeenCalled();
  });

  it("saves nothing for a second grant while the first still waits on the desk", async () => {
    const asked = nextApproval();
    const first = gate().grantInstructions(instructionRecord);
    const approval = await asked;

    const second = await gate().grantFolder({
      record: folderRecord,
      folder: "/work/acme",
      place: "apart",
    });

    expect(second).toEqual({ kind: "not_approved", outcome: "busy" });
    expect(grant).not.toHaveBeenCalled();
    await answer(approval, "no");
    await first;
    expect(save).not.toHaveBeenCalled();
  });

  it("logs why the earlier trust couldn't be read and still asks, naming it unreadable", async () => {
    get.mockRejectedValue(new Error("EACCES: permission denied"));
    const asked = nextApproval();
    const outcome = gate().grantInstructions(instructionRecord);
    const approval = await asked;

    expect(log).toHaveBeenCalledWith(expect.stringContaining("EACCES: permission denied"));
    expect(log).toHaveBeenCalledWith(expect.stringContaining("hub/ada"));
    await answer(approval, "no");
    expect(await outcome).toEqual({ kind: "not_approved", outcome: "declined" });
  });

  it("asks nothing and saves nothing for a folder the rules refuse", async () => {
    const request = vi.spyOn(host.desk, "request");
    const outcome = await gate().grantFolder({
      record: folderRecord,
      folder: "/work/acme",
      place: { holdsProfile: "HALONIC_HOME" },
    });
    expect(outcome).toMatchObject({ kind: "refused", refusal: "profile_inside" });
    expect(request).not.toHaveBeenCalled();
    expect(grant).not.toHaveBeenCalled();
  });
});
