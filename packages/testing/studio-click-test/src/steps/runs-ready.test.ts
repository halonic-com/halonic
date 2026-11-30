import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { fakeStudio } from "../fake-studio.test-helper.ts";
import type { StepContext } from "../runner.ts";
import { runsReady } from "./runs-ready.ts";

const gettingReady = "Getting runs ready…";
const waiting = `Acme ${gettingReady} 3 s`;
const ready = "Acme · Support reply";

/** A context whose page reads `page(n)` on its n-th read, counting from 1. */
function contextWithPages(page: (read: number) => string, text = "Acme"): StepContext {
  let reads = 0;
  const { context } = fakeStudio(text);
  return {
    ...context,
    driver: {
      ...context.driver,
      pageText: async () => {
        reads += 1;
        return page(reads);
      },
    },
  };
}

verifies("studio-click-test.runs-ready-step", () => {
  describe("the runs-ready step", () => {
    it("passes once Getting runs ready… goes, saying it showed", async () => {
      const outcome = await runsReady.run(
        contextWithPages((read) => (read <= 5 ? waiting : ready)),
      );
      expect(outcome).toEqual({ passed: true, note: `"${gettingReady}" showed, then went.` });
    });

    it("passes without a note when the host had started before the step looked", async () => {
      await expect(runsReady.run(contextWithPages(() => ready))).resolves.toEqual({
        passed: true,
      });
    });

    it("doesn't count a blank or failed read as the words gone", async () => {
      // The workspace step reads the page first; then a blank read comes between two that show the
      // words, and only the read after them has the words gone.
      const pages = (read: number) => {
        if (read <= 2) return waiting;
        if (read === 3) return "";
        return read === 4 ? waiting : ready;
      };
      const outcome = await runsReady.run(contextWithPages(pages));
      expect(outcome).toEqual({ passed: true, note: `"${gettingReady}" showed, then went.` });
    });

    it("fails as NO_PAGE_TEXT when every read of the page is blank", async () => {
      const outcome = await runsReady.run(contextWithPages(() => ""));
      expect(outcome).toMatchObject({ passed: false, code: "NO_PAGE_TEXT" });
    });

    it("fails as RUNS_NEVER_READY when the words stay for 90 seconds", async () => {
      const outcome = await runsReady.run(contextWithPages(() => waiting));
      expect(outcome).toMatchObject({ passed: false, code: "RUNS_NEVER_READY" });
      expect(outcome.passed ? "" : outcome.note).toContain("still shows after 90 s");
    });

    it("fails with the workspace step's own code when it can't reach the workspace", async () => {
      // Welcome shows Open demo, but the button can't be pressed: the demo never opens.
      const welcome = "Welcome Open demo Open folder";
      const outcome = await runsReady.run(contextWithPages(() => welcome, welcome));
      expect(outcome.passed).toBe(false);
      expect(outcome).not.toMatchObject({ code: "RUNS_NEVER_READY" });
    });
  });
});
