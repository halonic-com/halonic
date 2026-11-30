// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { RunsList } from "../runs-list.ts";
import { fakeSource } from "../source.test-helper.ts";
import { mondayMorning, summaryWith } from "../summary.test-helper.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { RunCanvasView } from "./run-canvas-page.tsx";
import type { RunCanvasHost } from "./run-canvas-service.tsx";
import { RunPaneClose } from "./run-layout.tsx";
import { entered, logOf } from "./run-log.test-helper.ts";
import type { RunViewProps } from "./run-page-props.ts";
import { StepLine, stepLineIn } from "./step-line.tsx";

afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const canvas: RunCanvasHost = { render: () => <div data-testid="canvas" /> };

async function openOnCanvas(
  runId: string,
  fake: ReturnType<typeof fakeSource>,
  props: Partial<RunViewProps> = {},
) {
  const root = render(
    <RunPaneClose close={vi.fn()}>
      <RunCanvasView
        list={new RunsList(fake.source)}
        runId={runId}
        canvas={canvas}
        now={() => mondayMorning}
        {...props}
      />
    </RunPaneClose>,
  );
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return root;
}

const running = summaryWith({ id: "run_a_7k2m9p" });
const threeSteps = logOf(running.id, [
  [0, entered("read")],
  [1, entered("classify")],
  [2, entered("draft")],
]);

const buttonNamed = (root: HTMLElement, name: string) =>
  [...root.querySelectorAll("button")].find((one) => one.textContent?.trim() === name);

/** A mark at a place on the screen, as the browser would lay it out. */
function markAt(top: number): HTMLElement {
  const mark = document.createElement("span");
  mark.setAttribute("data-step-mark", "");
  mark.getBoundingClientRect = () => new DOMRect(110, top, 20, 20);
  return mark;
}

verifies("runs.run-canvas-looks", () => {
  it("heads Every step and Details alike, with no header row", async () => {
    const root = await openOnCanvas(
      running.id,
      fakeSource([running], { [running.id]: threeSteps }),
    );
    const card = root.querySelector("aside");
    const headings = [...(card?.querySelectorAll("h2") ?? [])];
    expect(headings.map((heading) => heading.textContent)).toEqual(["Every step", "Details"]);
    for (const heading of headings) {
      expect(heading.className).toContain("text-label");
      expect(heading.className).toContain("uppercase");
    }
    expect(card?.querySelector("header")).toBeNull();
  });

  it("joins the steps' marks with a line and draws no rule between the steps", async () => {
    // jsdom lays nothing out; give the marks a size so the card draws its line.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 20, 20),
    );
    const root = await openOnCanvas(
      running.id,
      fakeSource([running], { [running.id]: threeSteps }),
    );
    const card = root.querySelector("aside");
    // The kit draws each row in its wide and its narrow layout, so each step's mark is there twice.
    expect(card?.querySelectorAll("[data-step-mark]")).toHaveLength(6);
    expect(card?.querySelector("[data-step-mark]")?.className).toContain("z-[1]");
    // The kit's flush rows draw their rule as the main cell's `::before`, which the card hides.
    expect(card?.querySelector("table")?.closest("[class*='before:hidden']")).not.toBeNull();
    expect(card?.querySelector("[data-part='step-line']")).not.toBeNull();
  });

  it("runs the line from the first step's mark to the last one's", () => {
    const box = document.createElement("div");
    box.getBoundingClientRect = () => new DOMRect(100, 50, 360, 400);
    // A mark of the layout the kit hides has no size.
    const hidden = document.createElement("span");
    hidden.setAttribute("data-step-mark", "");
    box.append(markAt(72), markAt(136), markAt(264), hidden);
    expect(stepLineIn(box)).toEqual({ left: 20, top: 32, height: 192 });
    // One step has nothing to join.
    const one = document.createElement("div");
    one.append(markAt(72));
    expect(stepLineIn(one)).toBeUndefined();
  });

  it("shows a failed run's banner as a strip across the pane with Run again and Copy details", async () => {
    const failed = summaryWith({
      id: "run_f_2k8m4p",
      status: "failed",
      reason: "model-unreachable",
      endedAt: mondayMorning.toISOString(),
    });
    const started = logOf(failed.id, [[0, entered("draft")]]).map((event) =>
      event.type === "run.started" ? { ...event, input: { message: "Hi" } } : event,
    );
    const root = await openOnCanvas(failed.id, fakeSource([failed], { [failed.id]: started }), {
      openRun: vi.fn(),
      runStart: { startRun: vi.fn(), askTrust: async () => "trusted" },
    });
    const strip = root.querySelector<HTMLElement>("section.bg-danger-soft");
    expect(strip?.className.split(" ")).toEqual(
      expect.arrayContaining(["min-h-12", "border-b", "border-border", "px-4"]),
    );
    // Edge to edge: a child of the page, not of the inset banner block.
    expect(strip?.parentElement?.className).toContain("w-full");
    expect(strip?.querySelector("span.size-5.rounded-full.bg-danger svg")).not.toBeNull();
    const again = buttonNamed(strip ?? root, "Run again");
    expect(again).toBeDefined();
    expect(buttonNamed(strip ?? root, "Copy details")).toBeDefined();
    // Each button is heard with the strip's sentence.
    for (const name of ["Run again", "Copy details"]) {
      const described = buttonNamed(strip ?? root, name)?.getAttribute("aria-describedby") ?? "";
      expect(document.getElementById(described)?.textContent).toContain(
        "Support reply failed in the step Draft.",
      );
    }
    expect(root.querySelector(".rounded-sm.bg-danger-soft")).toBeNull();
  });

  it("keeps a banner that isn't a failed one in the padded block under the header", async () => {
    const budget = summaryWith({
      id: "run_b_4n7q2w",
      status: "failed",
      reason: "budget",
      endedAt: mondayMorning.toISOString(),
    });
    const log = logOf(budget.id, [[0, entered("draft")]]);
    const root = await openOnCanvas(budget.id, fakeSource([budget], { [budget.id]: log }));
    expect(root.querySelector("section.bg-danger-soft")).toBeNull();
    const banner = root.querySelector("section[aria-label]");
    expect(banner?.parentElement?.className).toContain("py-3");
  });

  it("shows the banner of a run the sandbox stopped as a strip with See the step", async () => {
    const stopped = summaryWith({
      id: "run_s_8p3k6v",
      status: "failed",
      reason: "error",
      endedAt: mondayMorning.toISOString(),
    });
    const log = logOf(stopped.id, [
      [0, entered("install")],
      [
        1,
        {
          type: "sandbox.blocked",
          state: "install",
          agent: "writer",
          block: { kind: "network", host: "registry.acme.test", port: 443 },
          count: 1,
        },
      ],
      [2, { type: "run.failed", state: "install", error: "x" }],
    ]);
    const root = await openOnCanvas(stopped.id, fakeSource([stopped], { [stopped.id]: log }));
    const strip = root.querySelector<HTMLElement>("section.bg-danger-soft");
    expect(strip?.parentElement?.className).toContain("w-full");
    expect(strip?.textContent).toContain("registry.acme.test");
    expect(buttonNamed(strip ?? root, "See the step")).toBeDefined();
  });
});

/** The callback of the step line's observer, so a test can move a mark without a render. */
let resized: (() => void) | undefined;

verifies("runs.run-canvas-looks", () => {
  it("draws the line one whole pixel wide from the first mark to the last, and follows a mark", () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    // A mark's centre on a half pixel, as a 20px mark at an odd left gives at 100%.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      const top = this.dataset["top"];
      return top === undefined
        ? new DOMRect(100, 50, 360, 400)
        : new DOMRect(111, Number(top), 19, 20);
    });
    const root = render(
      <StepLine>
        <span data-step-mark="" data-top="72" />
        <span data-step-mark="" data-top="136" />
        <span data-step-mark="" data-top="200" />
      </StepLine>,
    );
    const line = () => root.querySelector<HTMLElement>("[data-part='step-line']");
    expect(line()?.style).toMatchObject({ left: "20px", top: "32px", height: "128px" });
    expect(line()?.className).not.toContain("translate");
    const last = root.querySelectorAll<HTMLElement>("[data-step-mark]")[2];
    if (last !== undefined) last.dataset["top"] = "264";
    act(() => resized?.());
    expect(line()?.style.height).toBe("192px");
  });

  it("puts a focused step's row over the line, so the line doesn't notch its ring", async () => {
    const root = await openOnCanvas(
      running.id,
      fakeSource([running], { [running.id]: threeSteps }),
    );
    const wrapper = root.querySelector("aside table")?.closest("[class*='before:hidden']");
    expect(wrapper?.className).toContain("[&_tr:has(>td:focus-visible)>td]:z-[2]");
  });
});
