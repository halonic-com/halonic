import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { approvalSignedText } from "@halonicjs/app";
import type { InboxItem } from "@halonicjs/ports";
import type { ProfileFolder, ProfilePlatform } from "@halonicjs/profile";
import { encodeBase64url } from "@halonicjs/std";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { approvalRoutes } from "../approvals/approval-routes.ts";
import { type HostApprovalDesk, startHostApprovalDesk } from "../approvals/host-approval-desk.ts";
import { type HostServer, startHostServer } from "../server/host-server.ts";
import { randomLaunchToken } from "../server/launch-token.ts";
import type { CheckedMessaging } from "./answer-checks.ts";
import { answerDigest } from "./answer-confirmation.ts";
import { answerRoutes } from "./answer-routes.ts";
import { answered, approve, risky } from "./risky-answer.test-helper.ts";

const hostId = "acme-host";
const workspace = "/acme";

let root: string;
let host: HostApprovalDesk;
let server: HostServer | undefined;
let token: string;
let confirmer: KeyPair;
let item: InboxItem;
const send = vi.fn(async () => answered);

beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), "halonic-risky-gate-")));
  const profile: ProfileFolder = {
    platform: process.platform as ProfilePlatform,
    root: join(root, "profile"),
  };
  host = await startHostApprovalDesk(profile, hostId, () => {});
  confirmer = (await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"])) as KeyPair;
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", confirmer.publicKey));
  await host.keys.register(encodeBase64url(raw));
  item = risky("hire", "Hire an agent", { reach: { agent: "Iris" } });
  send.mockClear();
  // The workspace's messaging as the answer checks read it: one risky item, `answer` a spy.
  const messaging = {
    messaging: { listInboxItems: async () => [item], answer: send },
    freshInboxItem: async (id: string) => (id === item.id ? item : undefined),
  } as unknown as CheckedMessaging;
  token = randomLaunchToken();
  server = await startHostServer(token, [
    ...approvalRoutes({ desk: host.desk, log: () => {} }),
    ...answerRoutes({
      messaging: { of: async (folder) => (folder === workspace ? messaging : undefined) },
      gate: { desk: host.desk, waitMs: 60_000 },
      log: () => {},
    }),
  ]);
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

async function post(path: string, body: unknown) {
  if (server === undefined) throw new Error("no host");
  const response = await fetch(`${server.url}${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as Reply };
}

/** The agent's risky approve, sent and waiting; resolves once the desk published it. */
async function askApprove() {
  const requested = new Promise<string>((resolve) => {
    const off = host.desk.events.on("approval.requested", (approval) => {
      off();
      resolve(approval.id);
    });
  });
  const reply = post("/v1/messaging/answer", { workspace, item: item.id, answer: approve });
  return { id: await requested, reply };
}

async function signed(id: string, answer: "yes" | "no", digest = answerDigest(item, approve)) {
  const text = new TextEncoder().encode(approvalSignedText(hostId, id, digest, answer));
  const signature = new Uint8Array(await crypto.subtle.sign("Ed25519", confirmer.privateKey, text));
  return { id, digest, answer, host: hostId, signature: encodeBase64url(signature) };
}

verifies("agent-host.approval-desk-gate", () => {
  it("emits approval requested and sends a risky approve only after a signed yes", async () => {
    const asked = await askApprove();
    expect(send).not.toHaveBeenCalled();
    const [open] = (await post("/v1/approvals/list", {})).body.approvals;
    // The whole confirmation, as the shell asks it: who asks, what the approve reaches, the option.
    expect(open).toMatchObject({
      id: asked.id,
      kind: "risky-answer",
      question:
        'Ada asks: Hire an agent\n\nAgent: Iris\n\nHalonic sends "Approve" only if you approve it here.',
    });

    await post("/v1/approvals/answer", await signed(asked.id, "yes"));

    expect(await asked.reply).toEqual({ status: 200, body: { result: answered } });
    expect(send).toHaveBeenCalledWith("hire", approve);
  });

  it("sends nothing on a signed no", async () => {
    const asked = await askApprove();
    await post("/v1/approvals/answer", await signed(asked.id, "no"));
    expect(await asked.reply).toMatchObject({
      status: 409,
      body: { error: { kind: "not_approved" }, outcome: "declined" },
    });
    expect(send).not.toHaveBeenCalled();
  });

  it("sends nothing when the item changed before the yes", async () => {
    const asked = await askApprove();
    item = { ...item, question: "Hire two agents" };
    await post("/v1/approvals/answer", await signed(asked.id, "yes"));
    expect((await asked.reply).status).toBe(409);
    expect(send).not.toHaveBeenCalled();
  });

  it("serves no unsigned confirmed send next to the desk", async () => {
    const reply = await post("/v1/messaging/answer-confirmed", {
      workspace,
      item: item.id,
      answer: approve,
      digest: answerDigest(item, approve),
    });
    expect(reply.status).toBe(404);
    expect(send).not.toHaveBeenCalled();
  });
});
