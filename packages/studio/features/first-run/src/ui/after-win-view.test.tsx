// @vitest-environment jsdom

import type { AfterCloseViewProps } from "@halonicjs/studio-feature-inbox/api";
import { EngineNotAnswering, WorkspaceUntrusted } from "@halonicjs/studio-shell";
import { verifies } from "@halonicjs/testing-spec";
import { act, type ComponentType } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { afterWinView, youDidItSource } from "../you-did-it.ts";
import { AfterWinView, type AfterWinViewProps } from "./after-win-view.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mounted: { root: Root; container: HTMLElement }[] = [];

afterEach(() => {
  for (const { root, container } of mounted.splice(0)) {
    act(() => root.unmount());
    container.remove();
  }
  vi.restoreAllMocks();
});

async function render(props: AfterWinViewProps): Promise<HTMLElement> {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => root.render(<AfterWinView {...props} />));
  return container;
}

function buttonNamed(container: HTMLElement, name: string): HTMLButtonElement | undefined {
  return [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === name,
  );
}

const startOf = (runAgain: () => Promise<string>, canStart = true) => ({
  canStart,
  runAgain: vi.fn(runAgain),
  canReview: false,
  review: vi.fn(async (): Promise<"trusted" | "declined"> => "declined"),
  onTrusted: vi.fn(() => () => {}),
});

/** Whether focus is on an element inside `container`, not left on the page body. */
function focusIn(container: HTMLElement): boolean {
  const focused = document.activeElement;
  return focused !== null && focused !== document.body && container.contains(focused);
}

verifies("first-run.you-did-it-run-again", () => {
  it("shows the Inbox's empty line with Run again", async () => {
    const container = await render({
      start: startOf(async () => "run_2"),
      openItem: vi.fn(),
    });
    expect(container.textContent).toContain("Approvals and questions from your runs show up here.");
    expect(buttonNamed(container, "Run again")).toBeDefined();
  });

  it("starts Support reply again and opens the new run's page", async () => {
    const start = startOf(async () => "run_2");
    const openItem = vi.fn();
    const container = await render({ start, openItem });
    await act(async () => buttonNamed(container, "Run again")?.click());
    expect(start.runAgain).toHaveBeenCalledOnce();
    expect(openItem).toHaveBeenCalledWith({ kind: "run", hub: "support", id: "run_2" });
  });

  it("says why a run didn't start, and Try again starts it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let attempt = 0;
    const start = startOf(async () => {
      attempt += 1;
      if (attempt === 1) throw new EngineNotAnswering();
      return "run_3";
    });
    const openItem = vi.fn();
    const container = await render({ start, openItem });
    await act(async () => buttonNamed(container, "Run again")?.click());
    expect(container.textContent).toContain("Couldn't start the run");
    expect(openItem).not.toHaveBeenCalled();
    // A wrapped failure message must stay start-aligned with its icon and Try again (HAL-22513).
    expect(buttonNamed(container, "Try again")?.parentElement?.closest(".text-center")).toBeNull();
    await act(async () => buttonNamed(container, "Try again")?.click());
    expect(openItem).toHaveBeenCalledWith({ kind: "run", hub: "support", id: "run_3" });
    expect(container.textContent).not.toContain("Couldn't start the run");
  });

  it("moves focus to the failure when Run again fails, so a screen reader reads it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const container = await render({
      start: startOf(async () => {
        throw new EngineNotAnswering();
      }),
      openItem: vi.fn(),
    });
    buttonNamed(container, "Run again")?.focus();
    await act(async () => buttonNamed(container, "Run again")?.click());
    expect(focusIn(container)).toBe(true);
    expect(document.activeElement?.textContent).toContain("Couldn't start the run");
  });

  it("starts one run however often Run again is clicked while it starts", async () => {
    let started: (runId: string) => void = () => {};
    const start = startOf(() => new Promise<string>((resolve) => (started = resolve)));
    const openItem = vi.fn();
    const container = await render({ start, openItem });
    const runAgain = buttonNamed(container, "Run again");
    await act(async () => {
      runAgain?.click();
      runAgain?.click();
      runAgain?.click();
    });
    expect(start.runAgain).toHaveBeenCalledOnce();
    await act(async () => started("run_2"));
    expect(openItem).toHaveBeenCalledOnce();
  });

  it("keeps the failure while Try again is pending, and a failed retry takes focus", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let fail: (error: unknown) => void = () => {};
    let attempt = 0;
    const start = startOf(() => {
      attempt += 1;
      if (attempt === 1) return Promise.reject(new EngineNotAnswering());
      return new Promise<string>((_, reject) => {
        fail = reject;
      });
    });
    const container = await render({ start, openItem: vi.fn() });
    await act(async () => buttonNamed(container, "Run again")?.click());
    const tryAgain = buttonNamed(container, "Try again");
    tryAgain?.focus();
    await act(async () => tryAgain?.click());
    expect(container.textContent).toContain("Couldn't start the run");
    expect(document.activeElement).toBe(tryAgain);
    await act(async () => fail(new EngineNotAnswering()));
    expect(focusIn(container)).toBe(true);
    expect(document.activeElement?.textContent).toContain("Couldn't start the run");
  });

  it("offers Review for an untrusted workspace, and once trusted focus goes to Run again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const start = {
      ...startOf(async () => {
        throw new WorkspaceUntrusted("This workspace isn't trusted yet, so nothing was started.");
      }),
      canReview: true,
      review: vi.fn(async (): Promise<"trusted" | "declined"> => "trusted"),
    };
    const container = await render({ start, openItem: vi.fn() });
    await act(async () => buttonNamed(container, "Run again")?.click());
    expect(buttonNamed(container, "Try again")).toBeUndefined();
    await act(async () => buttonNamed(container, "Review")?.click());
    expect(start.review).toHaveBeenCalledOnce();
    expect(container.textContent).not.toContain("Couldn't start the run");
    expect(document.activeElement).toBe(buttonNamed(container, "Run again"));
  });

  it("takes the failure away, leaving focus alone, when the workspace is trusted from the status bar", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const listeners = new Set<() => void>();
    const start = {
      ...startOf(async () => {
        throw new WorkspaceUntrusted("This workspace isn't trusted yet, so nothing was started.");
      }),
      onTrusted: vi.fn((listener: () => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      }),
    };
    const container = await render({ start, openItem: vi.fn() });
    await act(async () => buttonNamed(container, "Run again")?.click());
    expect(container.textContent).toContain("Couldn't start the run");
    expect(listeners.size).toBe(1);
    const elsewhere = document.body.appendChild(document.createElement("button"));
    elsewhere.focus();
    await act(async () => {
      for (const listener of listeners) listener();
    });
    expect(container.textContent).not.toContain("Couldn't start the run");
    expect(document.activeElement).toBe(elsewhere);
    expect(listeners.size).toBe(0);
    elsewhere.remove();
  });

  it("shows only the line where the app can't start a run or open its page", async () => {
    const noEngine = await render({
      start: startOf(async () => "run_2", false),
      openItem: vi.fn(),
    });
    expect(noEngine.textContent).toContain("Approvals and questions from your runs show up here.");
    expect(buttonNamed(noEngine, "Run again")).toBeUndefined();
    const noPage = await render({ start: startOf(async () => "run_2") });
    expect(buttonNamed(noPage, "Run again")).toBeUndefined();
  });

  it('is the pane "You did it" leaves once it closes', () => {
    const afterClose = afterWinView(() => startOf(async () => "run_2"));
    const firstRun = { isFirstRun: () => true };
    const youDidIt = { view: "YouDidItView", load: async () => ({}) };
    expect(youDidItSource(firstRun, youDidIt, afterClose).afterClose).toBe(afterClose);
  });

  it("loads the view with the first run's start as it loads, not before", async () => {
    const start = startOf(async () => "run_2");
    const read = vi.fn(() => start);
    const ref = afterWinView(read);
    expect(read).not.toHaveBeenCalled();
    const module = (await ref.load()) as Record<string, ComponentType<AfterCloseViewProps>>;
    const View = module[ref.view];
    if (View === undefined) throw new Error(`The module has no ${ref.view}.`);
    const openItem = vi.fn();
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    mounted.push({ root, container });
    await act(async () => root.render(<View openItem={openItem} />));
    expect(read).toHaveBeenCalled();
    await act(async () => buttonNamed(container, "Run again")?.click());
    expect(openItem).toHaveBeenCalledWith({ kind: "run", hub: "support", id: "run_2" });
  });
});
