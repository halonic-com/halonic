// The page's engine runs the daily tokens check on its tick (HAL-21509), and the Inbox's notices
// show what it found: a workspace with a token due within 7 days gets an Inbox row.

import { verifies, waitUntil } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { TokenReports } from "../inbox/token-reports.ts";
import { WorkspaceNotices } from "../inbox/workspace-notices.ts";
import { acmeFiles, fakeShell, serviceOn } from "./engine-service.testing.ts";

const tokensYaml = [
  "tokens:",
  "  - name: support-mailbox",
  "    provider: Acme",
  "    purpose: Reads the support mailbox",
  "    scopes: [read]",
  "    stored_in: [OS keychain]",
  "    used_in: [a workflow]",
  "    owner: Ops team",
  "    created: 2026-11-01",
  "    next_review: 2026-12-03",
  "",
].join("\n");

/** Runs that hold nothing: the notices here come from the tokens check alone. */
const noRuns = {
  list: async () => [],
  routine: () => undefined,
  workflow: () => undefined,
  monthlyBudget: () => undefined,
  currency: () => "EUR",
  subscribe: () => () => {},
};

verifies("studio.inbox-token-notices", () => {
  it("gives the Inbox a row for a token due for review within 7 days, from the engine's tick", async () => {
    const now = new Date("2026-11-29T08:00:00.000Z");
    const reports = new TokenReports(undefined, "/acme");
    const service = serviceOn(fakeShell(), acmeFiles({}, { "tokens.yaml": tokensYaml }), {
      clock: { now: () => now },
      reportTokens: (report) => reports.save(report),
    });
    const notices = new WorkspaceNotices({
      runs: noRuns,
      storage: undefined,
      location: "/acme",
      now: () => now,
      tokens: reports,
    });
    let heard = 0;
    notices.subscribe(() => heard++);

    await service.open();
    await waitUntil("the tokens check's report", () => reports.latest() !== undefined);

    expect(heard).toBe(1);
    expect((await notices.list()).map((notice) => [notice.kind, notice.title])).toEqual([
      ["token-due", "Token support-mailbox is due for review in 4 days"],
    ]);
    await service.close();
  });
});
