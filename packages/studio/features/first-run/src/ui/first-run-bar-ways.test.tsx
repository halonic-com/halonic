// @vitest-environment jsdom
import { PresentationProvider } from "@halonicjs/studio-kit";
import type { WorkspaceContext } from "@halonicjs/studio-shell";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { FirstRun, type FirstRunRuns } from "../first-run.ts";
import { FirstRunStart, FirstRunStartService } from "../first-run-start.ts";
import type { FirstRunState } from "../first-run-state.ts";
import { setupWords } from "../first-run-words.ts";
import { FirstRunBar } from "./first-run-bar.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mounted: { root: Root; container: HTMLElement }[] = [];

afterEach(() => {
  for (const { root, container } of mounted.splice(0)) {
    act(() => root.unmount());
    container.remove();
  }
});

const folder = "/docs/Acme demo";

/** A runs list with no runs, which never changes. */
const staticRuns: FirstRunRuns = {
  state: { runs: [], loaded: true, error: undefined, workflows: undefined },
  subscribe: () => () => {},
  source: { log: async () => [] },
};

/** The demo's first run, from a saved state. */
function firstRunOf(saved: FirstRunState) {
  let text: string | undefined = JSON.stringify(saved);
  const device = { folder, read: () => text, write: (next: string) => (text = next) };
  return new FirstRun(staticRuns, { isSample: () => true }, device, () => new Date(0));
}

const on = (step: Extract<FirstRunState, { kind: "on" }>["step"], extra = {}): FirstRunState => ({
  kind: "on",
  folder,
  since: "",
  step,
  ...extra,
});

/** The bar of `firstRun`, with the window's command runner `runCommand`. */
function renderBar(firstRun: FirstRun, runCommand = vi.fn()) {
  const start = new FirstRunStart(firstRun, undefined);
  const get = (key: unknown) => (key === FirstRunStartService ? start : firstRun);
  const context = { services: { get }, runCommand } as unknown as WorkspaceContext;
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  act(() =>
    root.render(
      <PresentationProvider presentation="desktop">
        <FirstRunBar context={context} />
      </PresentationProvider>,
    ),
  );
  return { bar: container, runCommand };
}

const buttonsOf = (bar: HTMLElement) =>
  [...bar.querySelectorAll("button")].map((button) => button.textContent);
const press = (bar: HTMLElement, label: string) =>
  act(() =>
    [...bar.querySelectorAll("button")].find((button) => button.textContent === label)?.click(),
  );
const stepText = (bar: HTMLElement) =>
  [...bar.querySelectorAll("li")].map((item) => item.textContent);

verifies("first-run.bar", () => {
  it("offers Something wrong? and Set up later on Pick a model", () => {
    const { bar } = renderBar(firstRunOf(on("model")));
    expect(buttonsOf(bar)).toEqual(["Something wrong?", "Set up later"]);
  });

  it("opens Check this computer from Something wrong?", () => {
    const { bar, runCommand } = renderBar(firstRunOf(on("model")));
    press(bar, "Something wrong?");
    expect(runCommand).toHaveBeenCalledWith("check-computer.open");
  });

  it("pauses the first run at Model with Set up later, so the setup item reads Step 2 of 4", () => {
    const firstRun = firstRunOf(on("model"));
    const { bar } = renderBar(firstRun);
    press(bar, "Set up later");
    expect(firstRun.state).toMatchObject({ kind: "paused", step: "model" });
    expect(firstRun.state.kind === "paused" && setupWords.progress(firstRun.state.step)).toBe(
      "Step 2 of 4 · Model",
    );
    expect(bar.querySelector("section")).toBeNull();
  });

  it("offers Something wrong? while the run waits for your answer", () => {
    const { bar } = renderBar(firstRunOf(on("approve")));
    expect(buttonsOf(bar)).toEqual(["Something wrong?"]);
  });

  it("offers no way out after a cancelled run, where the guide card's Run again goes on", () => {
    const { bar } = renderBar(firstRunOf(on("run", { ended: true })));
    expect(buttonsOf(bar)).toEqual([]);
  });
});

verifies("first-run.bar-won", () => {
  it("stays with all four steps ticked and no way out while You did it shows, then goes", () => {
    const firstRun = firstRunOf({ kind: "done", folder });
    const { bar } = renderBar(firstRun);
    expect(bar.querySelector("section")).toBeNull();

    let close = () => {};
    act(() => {
      close = firstRun.showWin();
    });
    expect(stepText(bar)).toEqual([
      "1 Demo, done",
      "2 Model, done",
      "3 Run, done",
      "4 Approve, done",
    ]);
    expect(bar.querySelector("[aria-current]")).toBeNull();
    expect(buttonsOf(bar)).toEqual([]);

    act(() => close());
    expect(bar.querySelector("section")).toBeNull();
  });

  it("doesn't stay in another folder, or once the first run is on again", () => {
    const elsewhere = firstRunOf({ kind: "done", folder: "/docs/Other" });
    elsewhere.showWin();
    expect(elsewhere.showsWin).toBe(false);
    const again = firstRunOf(on("demo"));
    again.showWin();
    expect(again.showsWin).toBe(false);
  });

  it("closes once, however often its close is called", () => {
    const firstRun = firstRunOf({ kind: "done", folder });
    const first = firstRun.showWin();
    const second = firstRun.showWin();
    first();
    first();
    expect(firstRun.showsWin).toBe(true);
    second();
    expect(firstRun.showsWin).toBe(false);
  });
});
