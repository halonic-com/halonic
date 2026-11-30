import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SetTimer } from "@halonicjs/adapter-scheduler-node";
import { systemSetTimer } from "@halonicjs/adapter-scheduler-node/node";
import { type ApprovalOutcome, approvalSignedText } from "@halonicjs/app";
import type { ProfileFolder, ProfilePlatform } from "@halonicjs/profile";
import { encodeBase64url } from "@halonicjs/std";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, expect, it } from "vitest";
import { type HostServer, startHostServer } from "../server/host-server.ts";
import { randomLaunchToken } from "../server/launch-token.ts";
import { approvalRoutes } from "./approval-routes.ts";
import { type HostApprovalDesk, startHostApprovalDesk } from "./host-approval-desk.ts";

const hostId = "acme-host";
const digest = "a".repeat(64);
const logged: string[] = [];

let root: string;
let profile: ProfileFolder;
let host: HostApprovalDesk;
let server: HostServer | undefined;
let token: string;
let confirmer: KeyPair;

beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), "halonic-approval-routes-")));
  profile = { platform: process.platform as ProfilePlatform, root: join(root, "profile") };
  logged.length = 0;
  host = await startHostApprovalDesk(profile, hostId, (text) => logged.push(text));
  confirmer = (await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"])) as KeyPair;
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", confirmer.publicKey));
  expect(await host.keys.register(encodeBase64url(raw))).toBe("registered");
  token = randomLaunchToken();
  server = await startHostServer(
    token,
    approvalRoutes({ desk: host.desk, log: logged.push.bind(logged) }),
  );
});

afterEach(async () => {
  await host.close();
  await server?.close();
  server = undefined;
  await rm(root, { recursive: true, force: true });
});

/** An Ed25519 key pair, as `generateKey` gives it. */
type KeyPair = { privateKey: CryptoKey; publicKey: CryptoKey };

/** What the routes answer, as far as these tests read it. */
type Reply = { approvals: { id: string }[] } & Record<string, unknown>;

async function post(path: string, body: unknown, bearer = token) {
  if (server === undefined) throw new Error("no host");
  const response = await fetch(`${server.url}${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as Reply };
}

/** An agent's risky action, run only when the desk says `approved`. */
function riskyAction(waitMs = 60_000): { ran: () => boolean; outcome: Promise<ApprovalOutcome> } {
  let ran = false;
  opened = new Promise((resolve) => {
    const off = host.desk.events.on("approval.requested", () => {
      off();
      resolve();
    });
  });
  const outcome = host.desk
    .request({
      kind: "risky-answer",
      question: "Delete acme's notes?",
      digest,
      waitMs,
      currentDigest: async () => digest,
    })
    .then((result) => {
      if (result === "approved") ran = true;
      return result;
    });
  return { ran: () => ran, outcome };
}

/** Settles when the last risky action's approval is published. */
let opened: Promise<void> = Promise.resolve();

/** The id of the approval that waits, as a client lists it once it is published. */
async function openId(): Promise<string> {
  await opened;
  const { body } = await post("/v1/approvals/list", {});
  const [approval] = body.approvals;
  if (approval === undefined) throw new Error("nothing waits");
  return approval.id;
}

async function signed(id: string, answer: "yes" | "no", key = confirmer.privateKey) {
  const text = new TextEncoder().encode(approvalSignedText(hostId, id, digest, answer));
  const signature = new Uint8Array(await crypto.subtle.sign("Ed25519", key, text));
  return { id, digest, answer, host: hostId, signature: encodeBase64url(signature) };
}

verifies("agent-host.approval-desk-gate", () => {
  it("runs the action only after the confirmer's signed yes, with no desktop running", async () => {
    const action = riskyAction();
    const id = await openId();
    expect(action.ran()).toBe(false);

    expect(await post("/v1/approvals/answer", await signed(id, "yes"))).toEqual({
      status: 200,
      body: { status: "approved" },
    });
    expect(await action.outcome).toBe("approved");
    expect(action.ran()).toBe(true);
  });

  it("blocks the action on a signed no", async () => {
    const action = riskyAction();
    const id = await openId();
    expect((await post("/v1/approvals/answer", await signed(id, "no"))).body).toEqual({
      status: "declined",
    });
    expect(await action.outcome).toBe("declined");
    expect(action.ran()).toBe(false);
  });

  it("blocks the action when nobody answers in time", async () => {
    const action = riskyAction(0);
    expect(await action.outcome).toBe("declined");
    expect(action.ran()).toBe(false);
    expect((await post("/v1/approvals/list", {})).body).toEqual({ approvals: [] });
  });

  it("counts a yes signed with another key, or for another approval, as no", async () => {
    const stranger = (await crypto.subtle.generateKey("Ed25519", true, [
      "sign",
      "verify",
    ])) as KeyPair;
    const first = riskyAction();
    const id = await openId();
    expect(
      (await post("/v1/approvals/answer", await signed(id, "yes", stranger.privateKey))).body,
    ).toEqual({ status: "declined" });
    expect(await first.outcome).toBe("declined");

    const second = riskyAction();
    const otherId = await openId();
    const forFirst = await signed(id, "yes");
    expect((await post("/v1/approvals/answer", { ...forFirst, id: otherId })).body).toEqual({
      status: "declined",
    });
    expect(await second.outcome).toBe("declined");
    expect(first.ran() || second.ran()).toBe(false);
  });

  it("never replays a yes: the approval id is its nonce", async () => {
    const first = riskyAction();
    const yes = await signed(await openId(), "yes");
    await post("/v1/approvals/answer", yes);
    expect(await first.outcome).toBe("approved");

    const second = riskyAction();
    expect((await post("/v1/approvals/answer", yes)).body).toEqual({ status: "unknown" });
    expect(second.ran()).toBe(false);
    expect((await post("/v1/approvals/list", {})).body.approvals).toHaveLength(1);
  });

  it("declines what was left open when the host starts again", async () => {
    const left = riskyAction();
    const id = await openId();
    const restarted = await startHostApprovalDesk(profile, hostId, (text) => logged.push(text));
    expect(await restarted.desk.list()).toEqual([]);
    expect(await restarted.desk.answer(await signed(id, "yes"))).toBe("unknown");
    expect(left.ran()).toBe(false);
    await restarted.close();
  });

  it("keeps the routes behind the launch token and serves no key registration", async () => {
    expect((await post("/v1/approvals/list", {}, "not-the-token")).status).toBe(401);
    const raw = new Uint8Array(32);
    expect(
      (await post("/v1/approvals/confirmer-key", { publicKey: encodeBase64url(raw) })).status,
    ).toBe(404);
  });

  it("stops its deadlines' wake-up on close, so the host can exit", async () => {
    const wakeUp = watchedTimers();
    const own = await startHostApprovalDesk(profile, hostId, () => {}, wakeUp.setTimer);
    expect(wakeUp.running()).toBeGreaterThan(0);
    await own.close();
    expect(wakeUp.running()).toBe(0);
  });

  it("stops its deadlines' wake-up when the desk fails to start", async () => {
    const wakeUp = watchedTimers();
    const broken: ProfileFolder = { ...profile, root: join(root, "broken") };
    await mkdir(join(broken.root, "approvals"), { recursive: true });
    await writeFile(join(broken.root, "approvals", "open-approvals.json"), "not a list");
    await expect(
      startHostApprovalDesk(broken, hostId, () => {}, wakeUp.setTimer),
    ).rejects.toThrow();
    expect(wakeUp.armed()).toBeGreaterThan(0);
    expect(wakeUp.running()).toBe(0);
  });
});

/** The system's timers, counting only the ones this desk arms and has not cancelled or run. */
function watchedTimers() {
  const live = new Set<object>();
  let armed = 0;
  const setTimer: SetTimer = (callback, delayMs) => {
    const handle = {};
    armed += 1;
    live.add(handle);
    const cancel = systemSetTimer(() => {
      live.delete(handle);
      callback();
    }, delayMs);
    return () => {
      live.delete(handle);
      cancel();
    };
  };
  return { setTimer, armed: () => armed, running: () => live.size };
}
