// @vitest-environment jsdom
import type { RunStartHost } from "@halonicjs/studio-feature-runs/api";
import { PresentationProvider } from "@halonicjs/studio-kit";
import type { WorkspaceContext } from "@halonicjs/studio-shell";
import { verifies } from "@halonicjs/testing-spec";
import { act, useSyncExternalStore } from "react";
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

/** A stand-in page: Pick a model while it is open, else Support reply's page. */
function Page({ firstRun }: { readonly firstRun: FirstRun }) {
  const picking = useSyncExternalStore(
    (listener) => firstRun.subscribe(listener),
    () => firstRun.isPicking,
  );
  return (
    <main>{picking ? <h1 key="picker">Pick a model</h1> : <h1 key="page">Support reply</h1>}</main>
  );
}

/**
 * The bar of `firstRun`, with the window's command runner `runCommand`, above a stand-in page.
 * `runStart` is the engine's run starter, which only some windows have.
 */
function renderBar(firstRun: FirstRun, runCommand = vi.fn(), runStart?: RunStartHost) {
  const start = new FirstRunStart(firstRun, runStart);
  const get = (key: unknown) => (key === FirstRunStartService ? start : firstRun);
  const announce = vi.fn();
  const context = {
    services: { get },
    runCommand,
    announcer: { announce },
  } as unknown as WorkspaceContext;
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  act(() =>
    root.render(
      <PresentationProvider presentation="desktop">
        <FirstRunBar context={context} />
        <Page firstRun={firstRun} />
      </PresentationProvider>,
    ),
  );
  return { bar: container, runCommand, announce, root, context };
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

  it("gives focus to the page's h1 that shows once Set up later closes Pick a model", () => {
    const firstRun = firstRunOf(on("model"));
    act(() => firstRun.pickModel());
    const { bar } = renderBar(firstRun);
    expect(bar.querySelector("h1")?.textContent).toBe("Pick a model");
    press(bar, "Set up later");
    expect(bar.querySelector("h1")?.textContent).toBe("Support reply");
    expect(document.activeElement).toBe(bar.querySelector("h1"));
  });

  it("adds Something wrong? once the run has been going 10 seconds", () => {
    vi.useFakeTimers();
    try {
      const { bar } = renderBar(firstRunOf(on("run")));
      expect(buttonsOf(bar)).toEqual([]);
      act(() => vi.advanceTimersByTime(9_999));
      expect(buttonsOf(bar)).toEqual([]);
      act(() => vi.advanceTimersByTime(1));
      expect(buttonsOf(bar)).toEqual(["Something wrong?"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("says once, politely, that Something wrong? is in the bar when the run passes 10 seconds", () => {
    vi.useFakeTimers();
    try {
      const firstRun = firstRunOf(on("run"));
      const { bar, announce, root, context } = renderBar(firstRun);
      const heading = bar.querySelector("h1");
      if (!heading) throw new Error("the stand-in page has no heading");
      heading.tabIndex = -1;
      heading.focus();
      act(() => vi.advanceTimersByTime(9_999));
      expect(announce).not.toHaveBeenCalled();
      act(() => vi.advanceTimersByTime(1));
      expect(announce).toHaveBeenCalledExactlyOnceWith(
        "The run is taking a while. If something seems wrong, use the Something wrong button in the first-run bar.",
        "polite",
      );
      expect(document.activeElement).toBe(heading);
      act(() =>
        root.render(
          <PresentationProvider presentation="desktop">
            <FirstRunBar context={context} />
            <Page firstRun={firstRun} />
          </PresentationProvider>,
        ),
      );
      act(() => vi.advanceTimersByTime(10_000));
      expect(buttonsOf(bar)).toEqual(["Something wrong?"]);
      expect(announce).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it("says it again when the run goes on after Approve and passes 10 seconds once more", () => {
    vi.useFakeTimers();
    try {
      const firstRun = firstRunOf(on("run"));
      const { announce } = renderBar(firstRun);
      act(() => vi.advanceTimersByTime(10_000));
      expect(announce).toHaveBeenCalledOnce();
      act(() => firstRun.send({ kind: "run-waiting" }));
      act(() => vi.advanceTimersByTime(10_000));
      expect(announce).toHaveBeenCalledOnce();
      act(() => firstRun.send({ kind: "run-started" }));
      act(() => vi.advanceTimersByTime(9_999));
      expect(announce).toHaveBeenCalledOnce();
      act(() => vi.advanceTimersByTime(1));
      expect(announce).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("says nothing when Something wrong? is there from the start, after a failed run or at Approve", () => {
    vi.useFakeTimers();
    try {
      const failed = renderBar(firstRunOf(on("run", { failed: true })));
      const approve = renderBar(firstRunOf(on("approve")));
      act(() => vi.advanceTimersByTime(10_000));
      expect(buttonsOf(failed.bar)).toEqual(["Something wrong?"]);
      expect(failed.announce).not.toHaveBeenCalled();
      expect(approve.announce).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("counts the 10 seconds again for a new run after one that went 10 seconds and ended", () => {
    vi.useFakeTimers();
    try {
      const firstRun = firstRunOf(on("run"));
      const { bar } = renderBar(firstRun);
      act(() => vi.advanceTimersByTime(10_000));
      expect(buttonsOf(bar)).toEqual(["Something wrong?"]);
      act(() => firstRun.send({ kind: "run-ended" }));
      expect(buttonsOf(bar)).toEqual([]);
      act(() => firstRun.send({ kind: "run-started" }));
      expect(buttonsOf(bar)).toEqual([]);
      act(() => vi.advanceTimersByTime(9_999));
      expect(buttonsOf(bar)).toEqual([]);
      act(() => vi.advanceTimersByTime(1));
      expect(buttonsOf(bar)).toEqual(["Something wrong?"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("drops an earlier stretch's count when the run goes on after Approve", () => {
    vi.useFakeTimers();
    try {
      const firstRun = firstRunOf(on("run"));
      const { bar } = renderBar(firstRun);
      act(() => vi.advanceTimersByTime(5_000));
      act(() => firstRun.send({ kind: "run-waiting" }));
      act(() => firstRun.send({ kind: "run-started" }));
      act(() => vi.advanceTimersByTime(5_000));
      expect(buttonsOf(bar)).toEqual([]);
      act(() => vi.advanceTimersByTime(5_000));
      expect(buttonsOf(bar)).toEqual(["Something wrong?"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows Something wrong? before Cancel run once the run has been going 10 seconds", () => {
    vi.useFakeTimers();
    try {
      const runStart = { cancelRun: vi.fn(async () => {}) } as unknown as RunStartHost;
      const { bar } = renderBar(firstRunOf(on("run")), vi.fn(), runStart);
      expect(buttonsOf(bar)).toEqual(["Cancel run"]);
      act(() => vi.advanceTimersByTime(10_000));
      expect(buttonsOf(bar)).toEqual(["Something wrong?", "Cancel run"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("counts the 10 seconds again for a new run after one that ended", () => {
    vi.useFakeTimers();
    try {
      const firstRun = firstRunOf(on("run", { ended: true }));
      const { bar } = renderBar(firstRun);
      act(() => vi.advanceTimersByTime(10_000));
      expect(buttonsOf(bar)).toEqual([]);
      act(() => firstRun.send({ kind: "run-started" }));
      expect(buttonsOf(bar)).toEqual([]);
      act(() => vi.advanceTimersByTime(10_000));
      expect(buttonsOf(bar)).toEqual(["Something wrong?"]);
    } finally {
      vi.useRealTimers();
    }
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
