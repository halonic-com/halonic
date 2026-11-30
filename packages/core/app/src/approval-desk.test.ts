import type { OpenApproval, Scheduler } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { ApprovalDesk, approvalSignedText, approvalTimerKey } from "./approval-desk.ts";

const digest = "a".repeat(64);
const otherDigest = "b".repeat(64);
const hostId = "acme-host";

/** A desk on in-memory ports; `sign` stands in for a registered confirmer's key. */
function deskWith(
  options: {
    now?: () => Date;
    left?: OpenApproval[];
    /** Runs inside `schedule` before the deadline is kept, to race it. */
    beforeSchedule?: () => Promise<void>;
    /** Runs inside `verify` before it answers, to race it. */
    beforeVerify?: () => Promise<void>;
    /** Runs inside `remove` before the approval goes, like a slow file store. */
    beforeRemove?: () => Promise<void>;
  } = {},
) {
  const stored = new Map((options.left ?? []).map((each) => [each.id, each]));
  const timers = new Map<string, string>();
  const signed = new Set<string>();
  const scheduler: Scheduler = {
    schedule: async (_key, timerId, at) => {
      await options.beforeSchedule?.();
      timers.set(timerId, at);
    },
    cancel: async (_key, timerId) => void timers.delete(timerId),
    pending: async () => [],
  };
  let nextId = 0;
  let itemDigest = digest;
  const desk = new ApprovalDesk({
    open: {
      put: async (approval) => void stored.set(approval.id, approval),
      get: async (id) => stored.get(id),
      remove: async (id) => {
        await options.beforeRemove?.();
        stored.delete(id);
      },
      list: async () => [...stored.values()],
    },
    keys: {
      verify: async (message, signature) => {
        await options.beforeVerify?.();
        return signed.has(`${signature}|${message}`);
      },
    },
    scheduler,
    hostId,
    newId: () => `approval-${++nextId}`,
    now: options.now ?? (() => new Date("2026-11-30T10:00:00.000Z")),
    onListenerError: (error) => {
      throw error;
    },
  });
  const seen: string[] = [];
  desk.events.subscribe((envelope) => seen.push(envelope.event));
  const request = () =>
    desk.request({
      kind: "risky-answer",
      question: "Approve the payment?",
      digest,
      waitMs: 60_000,
      currentDigest: async () => itemDigest,
    });
  /** Asks, and returns the outcome's promise once `approval.requested` is out. */
  const ask = async () => {
    const requested = new Promise<void>((published) => {
      const stop = desk.events.subscribe((envelope) => {
        if (envelope.event !== "approval.requested") return;
        stop();
        published();
      });
    });
    const outcome = request();
    await requested;
    return { outcome };
  };
  const sign = (
    id: string,
    answer: "yes" | "no",
    fields: { host?: string; digest?: string } = {},
  ) => {
    const command = {
      id,
      digest: fields.digest ?? digest,
      answer,
      host: fields.host ?? hostId,
      signature: `sig${id}`,
    };
    signed.add(
      `${command.signature}|${approvalSignedText(command.host, id, command.digest, answer)}`,
    );
    return command;
  };
  return {
    desk,
    seen,
    timers,
    ask,
    request,
    sign,
    changeItem: () => {
      itemDigest = otherDigest;
    },
  };
}

verifies("app.approval-desk", () => {
  it("publishes the request with a deadline and runs the action on a signed yes", async () => {
    const { desk, seen, timers, ask, sign } = deskWith();
    const { outcome } = await ask();
    const [open] = await desk.list();
    expect(open).toMatchObject({
      id: "approval-1",
      kind: "risky-answer",
      digest,
      expiresAt: "2026-11-30T10:01:00.000Z",
    });
    expect(timers.get("approval-1")).toBe("2026-11-30T10:01:00.000Z");
    expect(seen).toEqual(["approval.requested"]);
    expect(await desk.answer(sign("approval-1", "yes"))).toBe("approved");
    await expect(outcome).resolves.toBe("approved");
    expect(await desk.answer(sign("approval-1", "yes"))).toBe("unknown");
    expect(timers.size).toBe(0);
  });

  it("lets a client that connects after the request list it and answer it", async () => {
    const { desk, ask, sign } = deskWith();
    const { outcome } = await ask();
    const [late] = await desk.list();
    expect(await desk.answer(sign(late?.id ?? "", "no"))).toBe("declined");
    await expect(outcome).resolves.toBe("declined");
  });

  it("answers busy while another approval is open", async () => {
    const { ask, request } = deskWith();
    await ask();
    await expect(request()).resolves.toBe("busy");
  });

  it("declines when the deadline passes, and a later yes finds nothing", async () => {
    const { desk, ask, sign } = deskWith();
    const { outcome } = await ask();
    await desk.onTimer({
      key: approvalTimerKey,
      timerId: "approval-1",
      at: "2026-11-30T10:01:00.000Z",
    });
    await expect(outcome).resolves.toBe("declined");
    expect(await desk.answer(sign("approval-1", "yes"))).toBe("unknown");
  });

  it("declines a yes signed after the deadline even before the timer arrives", async () => {
    let now = new Date("2026-11-30T10:00:00.000Z");
    const { desk, ask, sign } = deskWith({ now: () => now });
    const { outcome } = await ask();
    now = new Date("2026-11-30T10:01:00.000Z");
    expect(await desk.answer(sign("approval-1", "yes"))).toBe("declined");
    await expect(outcome).resolves.toBe("declined");
  });

  it("declines an approval left open by an earlier start", async () => {
    const left: OpenApproval = {
      id: "approval-9",
      kind: "folder-trust",
      question: "Trust acme?",
      digest,
      expiresAt: "2026-11-30T10:01:00.000Z",
    };
    const { desk, seen } = deskWith({ left: [left] });
    await desk.start();
    expect(await desk.list()).toEqual([]);
    expect(seen).toEqual(["approval.answered"]);
  });

  it("answers item_changed when the item moved on since it was asked", async () => {
    const { desk, ask, sign, changeItem } = deskWith();
    const { outcome } = await ask();
    changeItem();
    expect(await desk.answer(sign("approval-1", "yes"))).toBe("item_changed");
    await expect(outcome).resolves.toBe("item_changed");
  });

  it("answers unknown for an id that names no open approval", async () => {
    const { desk } = deskWith();
    expect(await desk.answer({ id: "approval-1\n" })).toBe("unknown");
    expect(await desk.answer(null)).toBe("unknown");
  });
});

verifies("app.approval-desk", () => {
  const faults: Record<string, (sign: ReturnType<typeof deskWith>["sign"]) => unknown> = {
    unsigned: (sign) => ({ ...sign("approval-1", "yes"), signature: undefined }),
    "an unknown key": (sign) => ({ ...sign("approval-1", "yes"), signature: "sigother" }),
    "another host": (sign) => sign("approval-1", "yes", { host: "other-host" }),
    "a wrong digest": (sign) => sign("approval-1", "yes", { digest: otherDigest }),
    "an extra field": (sign) => ({ ...sign("approval-1", "yes"), keyId: "desktop" }),
    "a newline in a field": (sign) => ({ ...sign("approval-1", "yes"), host: `${hostId}\n` }),
    "an answer other than yes or no": (sign) => ({ ...sign("approval-1", "yes"), answer: "YES" }),
  };
  for (const [fault, command] of Object.entries(faults)) {
    it(`declines an answer with ${fault}`, async () => {
      const { desk, ask, sign } = deskWith();
      const { outcome } = await ask();
      expect(await desk.answer(command(sign))).toBe("declined");
      await expect(outcome).resolves.toBe("declined");
    });
  }
});

verifies("app.approval-desk", () => {
  it("opens only one of two requests made at the same moment", async () => {
    const { desk, request } = deskWith();
    const outcomes = [request(), request()];
    await expect(outcomes[1]).resolves.toBe("busy");
    expect(await desk.list()).toHaveLength(1);
  });

  it("settles an approval answered while its deadline is being set, without publishing it", async () => {
    let answerNow = async () => {};
    const { desk, seen, timers, request, sign } = deskWith({
      beforeSchedule: () => answerNow(),
    });
    answerNow = async () => {
      expect(await desk.answer(sign("approval-1", "no"))).toBe("declined");
    };
    await expect(request()).resolves.toBe("declined");
    expect(seen).toEqual(["approval.answered"]);
    expect(timers.size).toBe(0);
  });

  it("ends an approval once when its deadline passes during a yes", async () => {
    let racer = async () => {};
    const { desk, seen, ask, sign } = deskWith({ beforeVerify: () => racer() });
    const { outcome } = await ask();
    racer = () =>
      desk.onTimer({
        key: approvalTimerKey,
        timerId: "approval-1",
        at: "2026-11-30T10:01:00.000Z",
      });
    expect(await desk.answer(sign("approval-1", "yes"))).toBe("unknown");
    await expect(outcome).resolves.toBe("declined");
    expect(seen).toEqual(["approval.requested", "approval.answered"]);
  });

  it("removes the approval again when its deadline can't be set", async () => {
    let failing = true;
    const { desk, ask, request } = deskWith({
      beforeSchedule: async () => {
        if (failing) throw new Error("scheduler down");
      },
    });
    await expect(request()).rejects.toThrow("scheduler down");
    expect(await desk.list()).toEqual([]);
    failing = false;
    await ask();
    expect(await desk.list()).toHaveLength(1);
  });
});

verifies("app.approval-desk", () => {
  it("opens a new request made right after an approval ends, while a slow store still removes it", async () => {
    let release = () => {};
    const removing = new Promise<void>((done) => {
      release = done;
    });
    const { desk, ask, request, sign } = deskWith({ beforeRemove: () => removing });
    const { outcome } = await ask();
    const answered = desk.answer(sign("approval-1", "yes"));
    await expect(outcome).resolves.toBe("approved");
    const next = request();
    release();
    await answered;
    await expect.poll(() => desk.list()).toHaveLength(1);
    expect(await desk.answer(sign("approval-2", "no"))).toBe("declined");
    await expect(next).resolves.toBe("declined");
  });
});
