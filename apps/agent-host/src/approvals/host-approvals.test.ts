import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ProfileFolder, ProfilePlatform } from "@halonicjs/profile";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, expect, it } from "vitest";
import { riskyAnswerWaitMs } from "../messaging/risky-answer-gate.ts";
import { type HostServer, startHostServer } from "../server/host-server.ts";
import { randomLaunchToken } from "../server/launch-token.ts";
import {
  type HostApprovalRoutes,
  hostApprovalRoutes,
  localApprovalHostId,
} from "./host-approvals.ts";

const digest = "b".repeat(64);

let root: string;
let approvals: HostApprovalRoutes;
let server: HostServer;
let token: string;

beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), "halonic-host-approvals-")));
  const profile: ProfileFolder = {
    platform: process.platform as ProfilePlatform,
    root: join(root, "profile"),
  };
  approvals = hostApprovalRoutes(profile, () => {});
  token = randomLaunchToken();
  server = await startHostServer(token, approvals.routes);
});

afterEach(async () => {
  await approvals.close();
  await server.close();
  await rm(root, { recursive: true, force: true });
});

async function post(path: string, body: unknown): Promise<Record<string, unknown>> {
  const response = await fetch(`${server.url}${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return (await response.json()) as Record<string, unknown>;
}

verifies("agent-host.approval-desk-gate", () => {
  it("has risky answers wait on the desk its routes list and answer", async () => {
    const gate = approvals.riskyAnswers;
    if (gate === undefined) throw new Error("a host with a profile has the gate");
    expect(gate.waitMs).toBe(riskyAnswerWaitMs);
    const outcome = gate.desk.request({
      kind: "risky-answer",
      question: "Ada asks: Hire an agent",
      digest,
      waitMs: gate.waitMs,
      currentDigest: async () => digest,
    });

    let listed: { id: string; kind: string }[] = [];
    while (listed.length === 0) {
      listed = (await post("/v1/approvals/list", {}))["approvals"] as typeof listed;
    }
    expect(listed[0]?.kind).toBe("risky-answer");
    const answer = { id: listed[0]?.id, digest, answer: "no", host: localApprovalHostId };
    expect(await post("/v1/approvals/answer", { ...answer, signature: "unsigned" })).toEqual({
      status: "declined",
    });
    expect(await outcome).toBe("declined");
  });

  it("has no gate without a profile folder", async () => {
    const none = hostApprovalRoutes(undefined, () => {});
    expect(none.riskyAnswers).toBeUndefined();
    expect(none.routes).toEqual([]);
    await none.close();
  });
});
