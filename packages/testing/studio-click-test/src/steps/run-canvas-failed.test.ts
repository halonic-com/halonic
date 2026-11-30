import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import type { Rect } from "../webdriver.ts";
import { screenText } from "../words.ts";
import { noticeText } from "./notice-bell.ts";
import { failedRunParts, narrowPaneWindow, runCanvasFailed } from "./run-canvas-failed.ts";
import { runCanvasParts } from "./run-canvas-look.ts";
import { runsFilterParts } from "./runs-filters.ts";
import { runsColumnParts } from "./runs-list-column.ts";

const header: Rect = { x: 520, y: 40, width: 760, height: 56 };

/** What the fake Studio draws, as the step finds it; each part can be left out or changed. */
interface Drawn {
  readonly filtered?: boolean;
  readonly onCanvas?: boolean;
  readonly strip?: Rect | undefined;
  readonly pageInNarrowPane?: boolean;
}

/**
 * Draws Runs, whose text filter lists Weekly report's failed run, which opens on its canvas with
 * a strip under the header, and shows on the run page once the window is 1024 wide.
 */
function drawFailedRun(studio: FakeStudio, drawn: Drawn = {}): void {
  const { filtered = true, onCanvas = true, pageInNarrowPane = true } = drawn;
  const strip = "strip" in drawn ? drawn.strip : { ...header, y: 96, height: 52 };
  button(studio, "main", screenText.runs.text, () => {
    studio.elements.set(runsFilterParts.textFilter, 1);
  });
  studio.onType.set(runsFilterParts.textFilter, () => {
    if (filtered) studio.elements.set(runsColumnParts.firstRow, 1);
  });
  button(studio, "main", runsColumnParts.firstRow, () => {
    if (onCanvas) studio.elements.set(runCanvasParts.dockedCard, 1);
    studio.rects.set(failedRunParts.header, header);
    if (strip === undefined) return;
    studio.elements.set(failedRunParts.strip, 1);
    studio.rects.set(failedRunParts.strip, strip);
  });
  const setWindowSize = studio.context.driver.setWindowSize;
  studio.context.driver.setWindowSize = async (size) => {
    if (size.width === narrowPaneWindow.width && pageInNarrowPane) {
      studio.elements.set(runCanvasParts.pageHeading, 1);
    }
    return setWindowSize(size);
  };
}

/** Runs the step on a fake Studio drawn as `drawn` says. */
async function outcomeOf(drawn: Drawn = {}) {
  const studio = fakeStudio("Acme");
  drawFailedRun(studio, drawn);
  const outcome = await runCanvasFailed.run(studio.context);
  return { studio, outcome };
}

verifies("studio-click-test.run-canvas-failed", () => {
  it("passes a failed run with its strip under the header, then on the run page at 1024 wide", async () => {
    const { studio, outcome } = await outcomeOf();
    expect(outcome).toEqual({ passed: true });
    expect(studio.typed).toEqual([noticeText.weeklyReport.text]);
    expect(studio.resizes).toEqual([
      { width: 1280, height: 800 },
      narrowPaneWindow,
      { width: 800, height: 600 },
    ]);
  });

  it.each([
    ["no Weekly report run in the list", { filtered: false }, "NO_FAILED_RUN"],
    ["a run that isn't on its canvas", { onCanvas: false }, "RUN_NOT_ON_CANVAS"],
    ["no failed strip", { strip: undefined }, "NO_FAILED_STRIP"],
    [
      "a strip narrower than the header",
      { strip: { ...header, x: 536, width: 728 } },
      "STRIP_NOT_ACROSS",
    ],
    ["a strip 40px high", { strip: { ...header, height: 40 } }, "STRIP_TOO_LOW"],
    ["a run that stays on its canvas at 1024 wide", { pageInNarrowPane: false }, "RUN_NOT_ON_PAGE"],
  ])("fails %s", async (_case, drawn, code) => {
    const { studio, outcome } = await outcomeOf(drawn);
    expect(outcome).toMatchObject({ passed: false, code });
    expect(studio.windowSize).toEqual({ width: 800, height: 600 });
  });

  it("fails as NO_RUNS when Places has no Runs", async () => {
    const studio = fakeStudio("Acme");
    await expect(runCanvasFailed.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_RUNS",
    });
  });

  it("needs the notice bell's step, which leaves the failed run", () => {
    expect(runCanvasFailed.needs).toEqual(["notice-bell"]);
    expect(failedRunParts.strip).toContain("//section[@aria-label='Run failed']");
  });
});
