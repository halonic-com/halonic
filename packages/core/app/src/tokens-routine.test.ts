import { describe, expect, it } from "vitest";
import { type TokensReport, TokensRoutine } from "./tokens-routine.ts";

const tokensYaml = [
  "tokens:",
  "  - name: support-mailbox",
  "    provider: Acme Mail",
  "    purpose: Reads the support inbox",
  "    scopes: [mail.read]",
  "    stored_in: [OS keychain]",
  "    used_in: [support triage workflow]",
  "    owner: Support team",
  "    created: 2026-09-01",
  "    next_review: 2026-12-03",
  "  - name: reports-publisher",
  "    provider: Acme Docs",
  "    purpose: Publishes the weekly report",
  "    scopes: [docs.write]",
  "    stored_in: [OS keychain]",
  "    used_in: [weekly report routine]",
  "    owner: Reporting team",
  "    created: 2026-11-01",
  "    expires: 2027-11-01",
  "",
].join("\n");

function routineOver(files: Record<string, string>) {
  const reports: TokensReport[] = [];
  const reads: string[] = [];
  const routine = new TokensRoutine({
    readFile: async (name) => {
      reads.push(name);
      return files[name] ?? null;
    },
    dayOf: (at) => at.slice(0, 10),
    report: (report) => {
      reports.push(report);
    },
  });
  return { routine, reports, reads };
}

describe("TokensRoutine", () => {
  it("reports a token due for review within 7 days on the day's first tick", async () => {
    const { routine, reports } = routineOver({ "tokens.yaml": tokensYaml });
    await routine.onTick("2026-11-29T08:00:00Z");
    expect(reports).toHaveLength(1);
    const report = reports[0];
    expect(report?.kind).toBe("due");
    if (report?.kind !== "due") return;
    expect(report.due.map((d) => [d.token.name, d.level, d.daysLeft])).toEqual([
      ["support-mailbox", "review", 4],
    ]);
  });

  it("checks once a day", async () => {
    const { routine, reads } = routineOver({ "tokens.yaml": tokensYaml });
    await routine.onTick("2026-11-29T08:00:00Z");
    await routine.onTick("2026-11-29T09:00:00Z");
    await routine.onTick("2026-11-30T08:00:00Z");
    expect(reads).toEqual(["tokens.yaml", "tokens.yaml"]);
  });

  it("says nothing without a tokens.yaml or with nothing due", async () => {
    const none = routineOver({});
    await none.routine.onTick("2026-11-29T08:00:00Z");
    const early = routineOver({ "tokens.yaml": tokensYaml });
    await early.routine.onTick("2026-09-02T08:00:00Z");
    expect([...none.reports, ...early.reports]).toEqual([]);
  });

  it("reports a refused file by its problem", async () => {
    const { routine, reports } = routineOver({ "tokens.yaml": "tokens: [" });
    await routine.onTick("2026-11-29T08:00:00Z");
    expect(reports[0]?.kind).toBe("refused");
  });
});
