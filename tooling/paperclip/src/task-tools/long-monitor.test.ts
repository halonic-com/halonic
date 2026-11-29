import { describe, expect, test } from "vitest";
import { guardLongMonitor, type PrClearFacts, prHold, prOfRef } from "./long-monitor.ts";
import type { MonitorRequest } from "./next-step.ts";

const clear: PrClearFacts = {
  state: "open",
  draft: false,
  ciOk: "success",
  mergeable: "yes",
  approvedOnHead: true,
  requiredWorkflows: [],
  inQueue: false,
};

const long: MonitorRequest = {
  inMinutes: 720,
  ref: "halonic-com/halonic#5486",
  service: "github",
  maxChecks: 4,
};

describe("prOfRef", () => {
  test("reads a pull request ref and nothing else", () => {
    expect(prOfRef("halonic-com/halonic#5486")).toEqual({
      repo: "halonic-com/halonic",
      number: 5486,
    });
    expect(prOfRef("HAL-21742")).toBeUndefined();
    expect(prOfRef("deploy-7")).toBeUndefined();
  });
});

describe("prHold", () => {
  test("approved, green, no conflict and gate passed is clear", () => {
    expect(prHold(clear)).toBeUndefined();
    expect(prHold({ ...clear, approvedOnHead: false, inQueue: true })).toBeUndefined();
    expect(prHold({ ...clear, state: "merged", ciOk: "failure" })).toBeUndefined();
  });

  test("names what still holds it", () => {
    expect(prHold({ ...clear, approvedOnHead: false })).toBe("it has no approval on its head");
    expect(prHold({ ...clear, ciOk: "pending" })).toBe("ci-ok is pending");
    expect(prHold({ ...clear, draft: true })).toBe("it is a draft");
    expect(prHold({ ...clear, mergeable: "conflict" })).toBe("it conflicts with its base");
    expect(prHold({ ...clear, requiredWorkflows: ["Guard notes failure"] })).toBe(
      "the gate says Guard notes failure",
    );
  });
});

describe("guardLongMonitor", () => {
  test("caps a long monitor on an unapproved pull request to an hour and says to hand on", async () => {
    const guarded = await guardLongMonitor(long, "acme", async () =>
      prHold({ ...clear, approvedOnHead: false }),
    );
    expect(guarded.monitor).toEqual({ ...long, inMinutes: 60 });
    expect(guarded.note).toContain("capped from 720 to 60 min");
    expect(guarded.note).toContain("no approval on its head");
    expect(guarded.note).toContain("hand the task to the person the Merger");
  });

  test("caps when the status can't be read", async () => {
    const guarded = await guardLongMonitor(long, "acme", async () => {
      throw new Error("GitHub timed out");
    });
    expect(guarded.monitor.inMinutes).toBe(60);
    expect(guarded.note).toContain("GitHub timed out");
  });

  test("lets a long monitor through when the pull request is approved and clear", async () => {
    const guarded = await guardLongMonitor(long, "acme", async () => prHold(clear));
    expect(guarded).toEqual({ monitor: long, note: "" });
  });

  test("leaves a short monitor and a ref with no pull request unread", async () => {
    const unread = async () => {
      throw new Error("must not read");
    };
    expect(await guardLongMonitor({ ...long, inMinutes: 359 }, "acme", unread)).toEqual({
      monitor: { ...long, inMinutes: 359 },
      note: "",
    });
    const noPr = { ...long, ref: "HAL-21742" };
    expect(await guardLongMonitor(noPr, "acme", unread)).toEqual({ monitor: noPr, note: "" });
  });
});
