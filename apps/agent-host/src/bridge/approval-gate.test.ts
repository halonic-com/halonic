import { ApprovalDesk } from "@halonicjs/app";
import type { BridgeApprovalDecision, BridgeApprovals } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it, vi } from "vitest";
import { type HostServer, startHostServer } from "../server/host-server.ts";
import { randomLaunchToken } from "../server/launch-token.ts";
import { gatedApprovals } from "./approval-gate.ts";
import { approvalRoutes } from "./approval-routes.ts";

const token = randomLaunchToken();
const risky = { callId: "call_1", tool: "Bash", args: { command: "rm -rf build" } };
const waitMs = 60_000;
let server: HostServer | undefined;

afterEach(async () => {
  vi.useRealTimers();
  await server?.close();
  server = undefined;
});

function newDesk(): ApprovalDesk {
  return new ApprovalDesk((error) => {
    throw error;
  });
}

/** No desktop: Studio's dialog isn't there, as on a host that runs on its own. */
const noStudio: BridgeApprovals = {
  request: () => Promise.reject(new Error("Studio isn't running")),
};

/** Studio's dialog, open until the host closes it. */
function waitingStudio(): BridgeApprovals & { closed: () => boolean } {
  let closed = false;
  return {
    request: (_request, { signal }) =>
      new Promise<BridgeApprovalDecision>((_resolve, reject) => {
        signal.addEventListener("abort", () => {
          closed = true;
          reject(new Error("closed"));
        });
      }),
    closed: () => closed,
  };
}

function gate(desk: ApprovalDesk, studio: BridgeApprovals = noStudio): BridgeApprovals {
  return gatedApprovals(desk, {
    runId: "run_1",
    agentId: "writer",
    studio,
    studioFailed: () => {},
    waitMs,
  });
}

async function call(url: string, path: string, body?: unknown): Promise<unknown> {
  const response = await fetch(`${url}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return response.json();
}

verifies("agent-host.approval-desk", () => {
  it("holds a risky action, with no desktop running, until a client's answer says yes", async () => {
    const desk = newDesk();
    const requested: unknown[] = [];
    desk.events.on("approval.requested", (approval) => requested.push(approval));
    let ran = false;
    const action = gate(desk)
      .request(risky, { signal: new AbortController().signal })
      .then((decision) => {
        ran = decision.approved;
        return decision;
      });
    expect(requested).toMatchObject([{ id: "run_1:call_1", tool: "Bash", runId: "run_1" }]);
    await Promise.resolve();
    expect(ran).toBe(false);
    desk.answer("run_1:call_1", true, "web");
    await expect(action).resolves.toEqual({ approved: true });
    expect(ran).toBe(true);
  });

  it("blocks the action on a client's no", async () => {
    const desk = newDesk();
    const action = gate(desk).request(risky, { signal: new AbortController().signal });
    desk.answer("run_1:call_1", false, "phone");
    await expect(action).resolves.toEqual({ approved: false });
  });

  it("blocks the action when nobody answers in time, and closes Studio's dialog", async () => {
    vi.useFakeTimers();
    const desk = newDesk();
    const studio = waitingStudio();
    const action = gate(desk, studio).request(risky, { signal: new AbortController().signal });
    await vi.advanceTimersByTimeAsync(waitMs);
    await expect(action).resolves.toEqual({ approved: false });
    expect(studio.closed()).toBe(true);
    expect(desk.open()).toEqual([]);
  });

  it("takes Studio's dialog as one client whose answer decides", async () => {
    const desk = newDesk();
    const studio: BridgeApprovals = {
      request: async () => ({ approved: true, comment: "fine" }),
    };
    const action = gate(desk, studio).request(risky, { signal: new AbortController().signal });
    await expect(action).resolves.toEqual({ approved: true, comment: "fine" });
  });

  it("withdraws the approval when the run is cancelled", async () => {
    const desk = newDesk();
    const cancel = new AbortController();
    const action = gate(desk).request(risky, { signal: cancel.signal });
    cancel.abort(new Error("cancelled"));
    await expect(action).rejects.toThrow("cancelled");
    expect(desk.open()).toEqual([]);
  });

  it("lists the approval to a client that connects after the request, which answers it", async () => {
    const desk = newDesk();
    server = await startHostServer(token, approvalRoutes(desk));
    const action = gate(desk).request(risky, { signal: new AbortController().signal });
    const listed = await call(server.url, "/v1/approvals");
    expect(listed).toMatchObject({ approvals: [{ id: "run_1:call_1", tool: "Bash" }] });
    const answer = { id: "run_1:call_1", approved: true, client: "web" };
    expect(await call(server.url, "/v1/approvals/answer", answer)).toEqual({ status: "answered" });
    await expect(action).resolves.toEqual({ approved: true });
    expect(await call(server.url, "/v1/approvals/answer", answer)).toEqual({ status: "unknown" });
  });

  it("starts the event stream with the open approvals, then sends each answer", async () => {
    const desk = newDesk();
    server = await startHostServer(token, approvalRoutes(desk));
    const action = gate(desk).request(risky, { signal: new AbortController().signal });
    const response = await fetch(`${server.url}/v1/approvals/events`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader();
    const first = await reader?.read();
    expect(JSON.parse(first?.value ?? "")).toMatchObject({
      type: "open",
      approvals: [{ id: "run_1:call_1" }],
    });
    desk.answer("run_1:call_1", false, "studio");
    const next = await reader?.read();
    expect(JSON.parse(next?.value ?? "")).toMatchObject({
      type: "event",
      envelope: { event: "approval.answered", payload: { outcome: "denied", by: "studio" } },
    });
    await reader?.cancel();
    await expect(action).resolves.toEqual({ approved: false });
  });
});
