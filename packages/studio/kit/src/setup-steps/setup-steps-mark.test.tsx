// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it, vi } from "vitest";
import { render, unmountAll } from "../test/render.tsx";
import { type SetupStep, SetupSteps } from "./setup-steps.tsx";

afterEach(() => {
  unmountAll();
});

const offer: SetupStep = {
  id: "agent",
  title: "Add an agent to this folder",
  hint: "Give it a name and say what it should do.",
  done: false,
  label: "Step 1 of 1: Add an agent to this folder, not done",
  mark: "plus",
};

/** A step to do without a mark, called by its id. */
function step(id: string): SetupStep {
  return { id, title: `Do ${id}`, hint: `The ${id} step.`, done: false, label: `${id}, not done` };
}

/** Each row's circle, in order. */
function circlesOf(container: HTMLElement): HTMLElement[] {
  return [
    ...container.querySelectorAll<HTMLElement>(
      '[role="gridcell"] [aria-hidden="true"] > .rounded-full',
    ),
  ];
}

/** The circle of the only row, failing the test if there isn't one. */
function onlyCircle(container: HTMLElement): HTMLElement {
  const [circle] = circlesOf(container);
  if (circle === undefined) throw new Error("no circle");
  return circle;
}

verifies("kit.setup-steps-mark", () => {
  it("draws a marked step's circle with a plus and no number, in the to-do outline and colours", () => {
    const { container } = render(
      <SetupSteps label="Get set up" steps={[offer]} onOpen={vi.fn()} />,
    );
    const circle = onlyCircle(container);
    expect(circle.textContent).toBe("");
    expect(circle.querySelector("svg")).not.toBeNull();
    expect(circle.className).toContain("size-6");
    expect(circle.className).toContain("border-border-strong text-fg-muted");
    expect(circle.className).toContain("*:size-icon-sm");
    expect(container.querySelector(".text-fg-subtle > svg")).not.toBeNull();
  });

  it("keeps numbering three steps without a mark 1, 2, 3", () => {
    const steps = [step("start"), step("decide"), step("look")];
    const { container } = render(<SetupSteps label="Get set up" steps={steps} onOpen={vi.fn()} />);
    expect(circlesOf(container).map((circle) => circle.textContent)).toEqual(["1", "2", "3"]);
  });

  it("gives a marked step no number, so the steps after it still count from 1", () => {
    const steps = [offer, step("start"), step("decide")];
    const { container } = render(<SetupSteps label="Get set up" steps={steps} onOpen={vi.fn()} />);
    expect(circlesOf(container).map((circle) => circle.textContent)).toEqual(["", "1", "2"]);
  });

  it("draws the plus in `running` while the step's check runs", () => {
    const checking: SetupStep = {
      ...offer,
      check: { state: "checking", what: "Checking the folder…", since: new Date() },
    };
    const { container } = render(
      <SetupSteps label="Get set up" steps={[checking]} onOpen={vi.fn()} />,
    );
    const circle = onlyCircle(container);
    expect(circle.textContent).toBe("");
    expect(circle.querySelector("svg")).not.toBeNull();
    expect(circle.className).toContain("border-running text-running");
  });

  it("lets a check's problem and a done step's tick win over the mark", () => {
    const problem: SetupStep = {
      ...offer,
      id: "problem",
      check: { state: "problem", cause: "The folder is read-only.", actions: [] },
    };
    const done: SetupStep = { ...offer, id: "done", done: true };
    const { container } = render(
      <SetupSteps label="Get set up" steps={[problem, done]} onOpen={vi.fn()} />,
    );
    const [problemCircle, doneCircle] = circlesOf(container);
    expect(problemCircle?.textContent).toBe("!");
    expect(problemCircle?.className).toContain("border-attention");
    expect(doneCircle?.className).toContain("bg-success");
    expect(doneCircle?.querySelector("svg")).not.toBeNull();
  });
});
