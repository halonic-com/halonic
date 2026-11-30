// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it, vi } from "vitest";
import { reply } from "../page/page-fixtures.ts";
import { WorkflowCanvas } from "../page/workflow-canvas.tsx";
import { show, unmount } from "../test-support.tsx";

afterEach(unmount);
afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * Stops the clock and holds the light's animation frames, so the test decides when one runs
 * instead of the browser. Returns a function that runs the frames waiting now, at the stopped time.
 */
function holdFrames(): () => void {
  const stoppedAt = 1000;
  const waitingFrames: FrameRequestCallback[] = [];
  vi.spyOn(performance, "now").mockReturnValue(stoppedAt);
  vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((callback) =>
    waitingFrames.push(callback),
  );
  vi.spyOn(globalThis, "cancelAnimationFrame").mockImplementation(() => undefined);
  return () => {
    for (const frame of waitingFrames.splice(0)) frame(stoppedAt);
  };
}

/** Support reply's run waiting in "write" after "start": "done" is not reached. */
const waiting = {
  route: ["start", "write"],
  marks: { start: "done", write: "waiting" },
  active: "write",
} as const;

const card = (page: Element, stepId: string) => {
  const found = page.querySelector<HTMLElement>(`button[data-step="${stepId}"]`);
  if (found === null) throw new Error(`no card for ${stepId}`);
  return found;
};
const titleOf = (page: Element, stepId: string) =>
  (card(page, stepId).querySelector(".font-medium")?.className ?? "").split(" ");
const dotOf = (page: Element, stepId: string) =>
  card(page, stepId).querySelector<HTMLElement>("[data-testid=status-dot]");
const arrowGroups = (page: Element) =>
  [...page.querySelectorAll("svg g[class]")].filter((group) => group.querySelector("path"));

verifies("workflows.canvas.run-look", () => {
  it("draws the path taken 2 px in accent and every other arrow 1.5 px in border-control", async () => {
    const page = await show(<WorkflowCanvas workflow={reply} look="run" {...waiting} />);
    const [taken, other] = arrowGroups(page);
    expect(taken?.getAttribute("class")).toContain("text-accent ");
    expect(taken?.querySelector("path")?.getAttribute("stroke-width")).toBe("2");
    expect(other?.getAttribute("class")).toBe("text-border-control");
    expect(other?.querySelector("path")?.getAttribute("stroke-width")).toBe("1.5");
  });

  it("gives the step the run is in a border in its state's colour, picked or not", async () => {
    const page = await show(<WorkflowCanvas workflow={reply} look="run" {...waiting} />);
    expect(card(page, "write").className).toContain("border-warning");
    expect(card(page, "start").className).toContain("border-border");
    unmount();
    const picked = await show(
      <WorkflowCanvas workflow={reply} look="run" picked="write" {...waiting} />,
    );
    expect(card(picked, "write").className).toContain("border-warning ring-2 ring-accent");
    unmount();
    const running = await show(
      <WorkflowCanvas
        workflow={reply}
        look="run"
        {...waiting}
        marks={{ start: "done", write: "running" }}
      />,
    );
    expect(card(running, "write").className).toContain("border-accent");
    expect(card(running, "start").className).not.toContain("border-accent");
  });

  it("keeps a failed step's danger ring when the run stopped there", async () => {
    const page = await show(
      <WorkflowCanvas
        workflow={reply}
        look="run"
        route={["start", "write"]}
        marks={{ start: "done", write: "failed" }}
        failedStep="write"
      />,
    );
    expect(card(page, "write").className).toContain("border-danger");
    expect(card(page, "write").className).toContain("ring-2 ring-danger");
  });

  it("draws an 18 px dot centred on the card's corner, ringed in the ground, over the light", async () => {
    const page = await show(<WorkflowCanvas workflow={reply} look="run" {...waiting} />);
    const dot = dotOf(page, "write");
    expect(dot?.style.width).toBe("18px");
    expect(dot?.style.height).toBe("18px");
    // Placed from inside the 1 px border of the 200 px card: its centre is on the outer corner.
    expect(dot?.style.left).toBe("190px");
    expect(dot?.style.top).toBe("-10px");
    expect(dot?.className).toContain("ring-2 ring-surface-subtle");
    expect(dot?.className).toContain("z-[1]");
    expect(dot?.querySelector("svg")).not.toBeNull();
  });

  it("gives a soft or empty dot an opaque ground, so the light never shows through", async () => {
    const page = await show(<WorkflowCanvas workflow={reply} look="run" {...waiting} />);
    const classes = (dotOf(page, "write")?.className ?? "").split(" ");
    // The whole fill, so a tint that goes or fades to clear across the dot fails too.
    expect(dotOf(page, "write")?.className).toContain(
      "bg-surface bg-linear-to-r from-warning-soft to-warning-soft",
    );
    expect(classes).not.toContain("bg-warning-soft");
    unmount();
    const stopped = await show(
      <WorkflowCanvas workflow={reply} look="run" {...waiting} marks={{ start: "stopped" }} />,
    );
    expect((dotOf(stopped, "start")?.className ?? "").split(" ")).toContain("bg-surface");
  });

  it("rests the light on the dot's centre, the card's corner, with a 48 px glow round it", async () => {
    const runFrames = holdFrames();
    const page = await show(<WorkflowCanvas workflow={reply} look="run" {...waiting} />);
    const write = card(page, "write");
    const lights = page.querySelectorAll<HTMLElement>("[data-testid=point-of-light]");
    expect(lights).toHaveLength(1);
    const corner = `translate(${Number.parseFloat(write.style.left) + 200}px, ${Number.parseFloat(write.style.top)}px)`;
    expect(lights[0]?.style.transform).toBe(corner);
    // A frame drawn the moment it appears keeps it there: the float only eases in after that.
    runFrames();
    expect(lights[0]?.style.transform).toBe(corner);
    const glow = page.querySelector<HTMLElement>("[data-testid=point-of-light-glow]");
    expect(glow?.style.width).toBe("48px");
  });

  it("gives a step the run did not reach a subtle title and no dot", async () => {
    const page = await show(<WorkflowCanvas workflow={reply} look="run" {...waiting} />);
    expect(titleOf(page, "done")).toContain("text-fg-subtle");
    expect(card(page, "done").querySelector("[data-testid=status-dot]")).toBeNull();
    expect(titleOf(page, "write")).toContain("text-fg");
  });

  it("leaves the editor's canvas as it was", async () => {
    const page = await show(<WorkflowCanvas workflow={reply} {...waiting} />);
    const [taken, other] = arrowGroups(page);
    expect(taken?.getAttribute("class")).toContain("text-accent-text");
    expect(taken?.querySelector("path")?.getAttribute("stroke-width")).toBe("1.5");
    expect(other?.getAttribute("class")).toBe("text-fg-muted");
    expect(card(page, "write").className).toContain("border-border");
    expect(titleOf(page, "done")).toContain("text-fg");
    const dot = dotOf(page, "write");
    expect(dot?.style.width).toBe("10px");
    expect(dot?.className).not.toContain("ring-2");
    expect(dot?.className).toContain("bg-warning-soft");
    expect(dot?.className).not.toContain("bg-surface");
    const glow = page.querySelector<HTMLElement>("[data-testid=point-of-light-glow]");
    expect(glow?.style.width).toBe("24px");
  });
});
