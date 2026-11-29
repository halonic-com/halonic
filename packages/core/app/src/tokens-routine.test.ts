import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { TestCoordination } from "./testing/memory-coordination.ts";
import { type TokensReport, TokensRoutine } from "./tokens-routine.ts";

function token(name: string, date: string) {
  return [
    `  - name: ${name}`,
    "    provider: Acme",
    `    purpose: Used by ${name}`,
    "    scopes: [read]",
    "    stored_in: [OS keychain]",
    "    used_in: [a workflow]",
    "    owner: Ops team",
    "    created: 2026-11-01",
    `    ${date}`,
  ];
}

const tokensYaml = [
  "tokens:",
  ...token("support-mailbox", "next_review: 2026-12-03"),
  ...token("reports-publisher", "expires: 2027-11-01"),
  "",
].join("\n");

/** A routine whose clock reads `now.at`, sharing `coordination` with other hosts when given. */
function routineOver(
  files: Record<string, string>,
  coordination = new TestCoordination(),
  report?: (report: TokensReport) => void,
) {
  const now = { at: "2026-11-29T08:00:00Z" };
  const reports: TokensReport[] = [];
  const reads: string[] = [];
  const routine = new TokensRoutine({
    workspaceId: "ws-1",
    readFile: async (name) => {
      reads.push(name);
      return files[name] ?? null;
    },
    clock: { now: () => new Date(now.at) },
    coordination,
    report: report ?? ((each) => void reports.push(each)),
  });
  return { routine, reports, reads, now, coordination };
}

function dueOf(report: TokensReport | undefined) {
  return report?.kind === "due" ? report.due.map((d) => [d.token.name, d.level, d.daysLeft]) : [];
}

verifies("app.tokens-routine", () => {
  it("reports a token due for review within 7 days on the day's first tick", async () => {
    const { routine, reports } = routineOver({ "tokens.yaml": tokensYaml });
    await routine.onTick();
    expect(reports).toHaveLength(1);
    expect(reports[0]?.day).toBe("2026-11-29");
    expect(dueOf(reports[0])).toEqual([["support-mailbox", "review", 4]]);
  });

  it("reports notices and passed dates too, the soonest first", async () => {
    const yaml = [
      "tokens:",
      ...token("deploy-key", "expires: 2026-12-20"),
      ...token("support-mailbox", "next_review: 2026-12-03"),
      ...token("old-webhook", "expires: 2026-11-20"),
      "",
    ].join("\n");
    const { routine, reports } = routineOver({ "tokens.yaml": yaml });
    await routine.onTick();
    expect(dueOf(reports[0])).toEqual([
      ["old-webhook", "review", -9],
      ["support-mailbox", "review", 4],
      ["deploy-key", "notice", 21],
    ]);
  });

  it("checks once a UTC day, across hosts and restarts", async () => {
    const first = routineOver({ "tokens.yaml": tokensYaml });
    await first.routine.onTick();
    const second = routineOver({ "tokens.yaml": tokensYaml }, first.coordination);
    second.now.at = "2026-11-29T23:59:00+00:00";
    await second.routine.onTick();
    expect(second.reads).toEqual([]);
    second.now.at = "2026-11-30T00:01:00Z";
    await second.routine.onTick();
    expect(second.reports.map((r) => r.day)).toEqual(["2026-11-30"]);
  });

  it("takes the day in UTC, whatever the host's zone", async () => {
    const { routine, reports, now } = routineOver({ "tokens.yaml": tokensYaml });
    now.at = "2026-11-30T00:30:00+02:00";
    await routine.onTick();
    expect(reports[0]?.day).toBe("2026-11-29");
  });

  it("leaves the day unchecked when the report throws, and tries again on the next tick", async () => {
    let fail = true;
    const reports: TokensReport[] = [];
    const { routine } = routineOver({ "tokens.yaml": tokensYaml }, undefined, (report) => {
      if (fail) throw new Error("inbox unavailable");
      reports.push(report);
    });
    await expect(routine.onTick()).rejects.toThrow("inbox unavailable");
    fail = false;
    await routine.onTick();
    expect(dueOf(reports[0])).toEqual([["support-mailbox", "review", 4]]);
  });

  it("says nothing without a tokens.yaml or with nothing due", async () => {
    const none = routineOver({});
    await none.routine.onTick();
    const early = routineOver({ "tokens.yaml": tokensYaml });
    early.now.at = "2026-09-02T08:00:00Z";
    await early.routine.onTick();
    expect([...none.reports, ...early.reports]).toEqual([]);
  });

  it("reports a refused file by its problem", async () => {
    const { routine, reports } = routineOver({ "tokens.yaml": "tokens: [" });
    await routine.onTick();
    expect(reports[0]?.kind).toBe("refused");
  });
});

verifies("app.tokens-routine-overlap", () => {
  it("does nothing on a tick that comes while the last one still runs", async () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const reports: TokensReport[] = [];
    const { routine } = routineOver({ "tokens.yaml": tokensYaml }, undefined, async (report) => {
      await held;
      reports.push(report);
    });
    const ticks = [routine.onTick(), routine.onTick()];
    release();
    await Promise.all(ticks);
    expect(reports).toHaveLength(1);
  });
});
