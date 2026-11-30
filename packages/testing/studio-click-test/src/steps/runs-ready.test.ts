import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import type { StepContext } from "../runner.ts";
import { runsReady } from "./runs-ready.ts";

const gettingReady = "Getting runs ready…";

/** The studio's context, whose page shows Getting runs ready… for its first `readsShowing` reads. */
function contextFor(studio: FakeStudio, readsShowing: number): StepContext {
  let reads = 0;
  const { driver } = studio.context;
  return {
    ...studio.context,
    driver: {
      ...driver,
      pageText: async () => {
        reads += 1;
        return reads <= readsShowing ? `Acme ${gettingReady} 3 s` : "Acme · Support reply";
      },
    },
  };
}

verifies("studio-click-test.runs-ready-step", () => {
  describe("the runs-ready step", () => {
    it("passes once Getting runs ready… goes, saying it showed", async () => {
      const outcome = await runsReady.run(contextFor(fakeStudio("Acme"), 5));
      expect(outcome).toEqual({
        passed: true,
        note: `"${gettingReady}" showed, then went.`,
      });
    });

    it("passes without a note when the host had started before the step looked", async () => {
      await expect(runsReady.run(contextFor(fakeStudio("Acme"), 0))).resolves.toEqual({
        passed: true,
      });
    });

    it("fails as RUNS_NEVER_READY when the words stay for 90 seconds", async () => {
      const outcome = await runsReady.run(contextFor(fakeStudio("Acme"), Number.POSITIVE_INFINITY));
      expect(outcome).toMatchObject({ passed: false, code: "RUNS_NEVER_READY" });
      expect(outcome.passed ? "" : outcome.note).toContain("still shows after 90 s");
    });
  });
});
