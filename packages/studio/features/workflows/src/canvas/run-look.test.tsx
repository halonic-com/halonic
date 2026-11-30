// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it } from "vitest";
import { reply } from "../page/page-fixtures.ts";
import { CARD_BORDER, RUN_DOT } from "../page/step-card.tsx";
import { WorkflowCanvas } from "../page/workflow-canvas.tsx";
import { show, unmount } from "../test-support.tsx";

afterEach(unmount);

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
  });

  it("draws an 18 px dot centred on the card's corner, ringed in the ground, over the light", async () => {
    const page = await show(<WorkflowCanvas workflow={reply} look="run" {...waiting} />);
    const dot = card(page, "write").querySelector<HTMLElement>("[data-testid=status-dot]");
    expect(dot?.style.width).toBe(`${RUN_DOT}px`);
    // Placed from inside the 1 px border: its centre is on the outer top-right corner.
    expect(Number.parseFloat(dot?.style.left ?? "") + CARD_BORDER + RUN_DOT / 2).toBe(200);
    expect(Number.parseFloat(dot?.style.top ?? "") + CARD_BORDER + RUN_DOT / 2).toBe(0);
    expect(dot?.className).toContain("ring-2 ring-surface-subtle");
    expect(dot?.className).toContain("z-[1]");
    expect(dot?.querySelector("svg")).not.toBeNull();
    expect(page.querySelectorAll("[data-testid=point-of-light]")).toHaveLength(1);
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
    const dot = card(page, "write").querySelector<HTMLElement>("[data-testid=status-dot]");
    expect(dot?.style.width).toBe("10px");
    expect(dot?.className).not.toContain("ring-2");
  });
});
