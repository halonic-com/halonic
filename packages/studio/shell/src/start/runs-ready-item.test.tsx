// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, type MockInstance, vi } from "vitest";
import { type Announcer, createAnnouncer } from "../announcer/announcer.ts";
import { EngineStarting } from "../engine/engine-starting.ts";
import { installFakePopover } from "../test-support/fake-popover.ts";
import { FakeWelcomeStart } from "../test-support/fake-welcome-start.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { RunsReadyItem } from "./runs-ready-item.tsx";

const description = "You can work on files now. Runs and the assistant start once this is done.";

let start: FakeWelcomeStart;
let announcer: Announcer;
let announce: MockInstance<Announcer["announce"]>;
let uninstallPopover: () => void;

beforeEach(() => {
  uninstallPopover = installFakePopover();
  start = new FakeWelcomeStart();
  announcer = createAnnouncer();
  announce = vi.spyOn(announcer, "announce");
});

afterEach(() => {
  unmountAll();
  announcer.dispose();
  uninstallPopover();
});

function renderItem(engineStarting?: EngineStarting) {
  return render(
    <RunsReadyItem start={start} engineStarting={engineStarting} announcer={announcer} />,
  );
}

verifies("shell.runs-ready-item", () => {
  it("shows nothing during the first 2 seconds", () => {
    const root = renderItem();
    act(() => start.answer({ state: "starting", phase: "wsl_ready", seconds: 1 }));

    expect(root.textContent).toBe("");
  });

  it("shows Getting runs ready… with the time waited and what works meanwhile", () => {
    const root = renderItem();
    act(() => start.answer({ state: "starting", phase: "wsl_ready", seconds: 14 }));

    expect(root.textContent).toContain("Getting runs ready…");
    expect(root.textContent).toContain("14 s");
    const tooltip = root.querySelector("[role=tooltip]") as HTMLElement;
    expect(tooltip.textContent).toBe(description);
    expect(root.querySelector("[tabindex]")?.getAttribute("aria-describedby")).toBe(tooltip.id);
    expect(root.querySelector('button, [role="progressbar"], [title]')).toBeNull();
  });

  it("is a Tab stop whose description shows on keyboard focus and hides on Escape", () => {
    const root = renderItem();
    act(() => start.answer({ state: "starting", phase: "wsl_ready", seconds: 14 }));
    const item = root.querySelector("[tabindex]") as HTMLElement;
    const tooltip = root.querySelector("[role=tooltip]") as HTMLElement;
    expect(item.tabIndex).toBe(0);
    expect(tooltip.hasAttribute("data-popover-open")).toBe(false);

    // jsdom guesses `:focus-visible`; Tab's focus is the keyboard's.
    const matches = item.matches.bind(item);
    vi.spyOn(item, "matches").mockImplementation((selector) =>
      selector === ":focus-visible" ? true : matches(selector),
    );
    act(() => item.focus());
    expect(tooltip.hasAttribute("data-popover-open")).toBe(true);

    act(() => {
      item.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(tooltip.hasAttribute("data-popover-open")).toBe(false);
    expect(document.activeElement).toBe(item);
  });

  it("hands its focus to the status bar's first control when it goes", () => {
    const root = render(
      <footer>
        <RunsReadyItem start={start} announcer={announcer} />
        <button type="button">1 error</button>
      </footer>,
    );
    act(() => start.answer({ state: "starting", phase: "wsl_ready", seconds: 14 }));
    act(() => (root.querySelector("[tabindex]") as HTMLElement).focus());

    act(() => start.answer({ state: "ready", phase: "host_started", seconds: 15 }));
    expect(root.textContent).not.toContain("Getting runs ready…");
    expect(document.activeElement).toBe(root.querySelector("button"));
  });

  it("hides while the frame says Starting the engine…", async () => {
    let started: () => void = () => undefined;
    const engineStarting = new EngineStarting(new Promise<void>((resolve) => (started = resolve)));
    const root = renderItem(engineStarting);
    act(() => start.answer({ state: "starting", phase: "engine_ready", seconds: 5 }));
    expect(root.textContent).not.toContain("Getting runs ready…");

    await act(async () => started());
    expect(root.textContent).toContain("Getting runs ready…");
  });

  it("says Runs and the assistant are ready once, only after it showed", () => {
    const root = renderItem();
    act(() => start.answer({ state: "starting", phase: "wsl_ready", seconds: 1 }));
    act(() => start.answer({ state: "ready", phase: "host_started", seconds: 1 }));
    expect(announce).not.toHaveBeenCalled();

    act(() => start.answer({ state: "starting", phase: "wsl_ready", seconds: 3 }));
    act(() => start.answer({ state: "ready", phase: "host_started", seconds: 4 }));
    expect(root.textContent).toBe("");
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith("Runs and the assistant are ready.");
  });

  it("goes without a word when the start fails", () => {
    const root = renderItem();
    act(() => start.answer({ state: "starting", phase: "wsl_ready", seconds: 3 }));
    act(() => start.answer({ state: "failed", seconds: 60, cause: "timed_out" }));

    expect(root.textContent).toBe("");
    expect(announce).not.toHaveBeenCalled();
  });
});
