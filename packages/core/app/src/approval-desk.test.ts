import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { ApprovalDesk, type OpenApproval } from "./approval-desk.ts";

const approval: OpenApproval = {
  id: "acme-run:call-1",
  runId: "acme-run",
  agentId: "writer",
  tool: "Bash",
  args: { command: "rm -rf build" },
  expiresAt: "2026-11-30T10:05:00.000Z",
};

function deskWithLog(): { desk: ApprovalDesk; seen: string[] } {
  const desk = new ApprovalDesk((error) => {
    throw error;
  });
  const seen: string[] = [];
  desk.events.subscribe((envelope) => seen.push(envelope.event));
  return { desk, seen };
}

verifies("app.approval-desk", () => {
  it("publishes the request and resolves with the first client's yes", async () => {
    const { desk, seen } = deskWithLog();
    const outcome = desk.request(approval);
    expect(seen).toEqual(["approval.requested"]);
    expect(desk.answer(approval.id, true, "phone")).toBe("answered");
    expect(desk.answer(approval.id, false, "studio")).toBe("unknown");
    await expect(outcome).resolves.toBe("approved");
    expect(seen).toEqual(["approval.requested", "approval.answered"]);
    expect(desk.open()).toEqual([]);
  });

  it("lists a waiting approval to a client that connects late, which can answer no", async () => {
    const { desk } = deskWithLog();
    const outcome = desk.request(approval);
    const late = desk.open();
    expect(late).toEqual([approval]);
    desk.answer(late[0]?.id ?? "", false, "web");
    await expect(outcome).resolves.toBe("denied");
  });

  it("takes an expired approval as no, and a later yes changes nothing", async () => {
    const { desk } = deskWithLog();
    const outcome = desk.request(approval);
    expect(desk.expire(approval.id)).toBe("answered");
    expect(desk.answer(approval.id, true, "phone")).toBe("unknown");
    await expect(outcome).resolves.toBe("timed-out");
  });

  it("refuses a second request with an id that still waits", () => {
    const { desk } = deskWithLog();
    void desk.request(approval);
    expect(() => desk.request(approval)).toThrow(/already waits/);
  });
});
