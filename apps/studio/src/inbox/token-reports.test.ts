import type { TokensReport } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import type { TokenDue } from "@halonicjs/workspace";
import { expect, it } from "vitest";
import { TokenReports, tokenNotices } from "./token-reports.ts";

function due(name: string, reason: TokenDue["reason"], dueOn: string): TokenDue {
  return { token: { name }, dueOn, reason, daysLeft: 0, level: "review" } as unknown as TokenDue;
}

const report: TokensReport = {
  kind: "due",
  day: "2026-11-29",
  due: [
    due("old-webhook", "expires", "2026-11-20"),
    due("support-mailbox", "review", "2026-11-30"),
    due("deploy-key", "expires", "2026-12-20"),
  ],
};

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  };
}

verifies("studio.inbox-token-notices", () => {
  it("words each token due, counted from today", () => {
    expect(tokenNotices(report, "2026-11-29").map((notice) => [notice.key, notice.title])).toEqual([
      ["token-due:old-webhook:2026-11-20", "Token old-webhook expired 9 days ago"],
      ["token-due:support-mailbox:2026-11-30", "Token support-mailbox is due for review in 1 day"],
      ["token-due:deploy-key:2026-12-20", "Token deploy-key expires in 21 days"],
    ]);
    expect(tokenNotices(report, "2026-11-30")[1]?.title).toBe(
      "Token support-mailbox is due for review today",
    );
  });

  it("says when tokens.yaml was refused, and nothing without a report", () => {
    const refused = { kind: "refused", day: "2026-11-29" } as unknown as TokensReport;
    expect(tokenNotices(refused, "2026-11-29").map((notice) => notice.title)).toEqual([
      "tokens.yaml couldn't be read, so no token was checked",
    ]);
    expect(tokenNotices(undefined, "2026-11-29")).toEqual([]);
  });

  it("keeps the latest report per folder, for another window on it", () => {
    const storage = memoryStorage();
    new TokenReports(storage, "/acme").save(report);
    expect(new TokenReports(storage, "/acme").latest()).toEqual(report);
    expect(new TokenReports(storage, "/other").latest()).toBeUndefined();
  });

  it("keeps the report for the session when storage refuses", () => {
    const refusing = {
      getItem: () => {
        throw new Error("no storage");
      },
      setItem: () => {
        throw new Error("no storage");
      },
    };
    const reports = new TokenReports(refusing, "/acme");
    reports.save(report);
    expect(reports.latest()).toEqual(report);
  });
});
