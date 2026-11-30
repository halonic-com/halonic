// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { RunsList } from "../runs-list.ts";
import { fakeSource } from "../source.test-helper.ts";
import { mondayMorning, summaryWith } from "../summary.test-helper.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { RunPaneClose } from "./run-layout.tsx";
import { narrowestCanvasPane, RunCanvasOrPage } from "./run-page.tsx";

afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const running = summaryWith({ id: "run_a_7k2m9p" });

/** Opens the run beside the list in a content pane `width` pixels wide. */
async function openInPane(width: number) {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    width,
  } as DOMRect);
  const canvas = { render: () => <div data-testid="canvas" /> };
  const root = render(
    <RunPaneClose close={() => {}}>
      <RunCanvasOrPage
        list={new RunsList(fakeSource([running]).source)}
        runId={running.id}
        canvas={canvas}
        now={() => mondayMorning}
      />
    </RunPaneClose>,
  );
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return root;
}

verifies("runs.run-canvas", () => {
  it("shows the run on the run page while the content pane is narrower than 720px", async () => {
    const root = await openInPane(narrowestCanvasPane - 1);
    expect(root.querySelector("[data-testid=canvas]")).toBeNull();
    // The run page's visible h1, not the canvas view's screen-reader one.
    expect(root.querySelector("h1")?.className).not.toContain("sr-only");
  });

  it("shows the run on its canvas from 720px", async () => {
    const root = await openInPane(narrowestCanvasPane);
    expect(root.querySelector("[data-testid=canvas]")).not.toBeNull();
  });
});
