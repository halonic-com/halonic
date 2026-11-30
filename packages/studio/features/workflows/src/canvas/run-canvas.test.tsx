// @vitest-environment jsdom

import { KindedError } from "@halonicjs/std";
import type { RunRow } from "@halonicjs/studio-feature-runs/api";
import { verifies } from "@halonicjs/testing-spec";
import { act, useState } from "react";
import { afterEach, expect, it } from "vitest";
import { reply } from "../page/page-fixtures.ts";
import { memoryHost, memoryRuns, runSummary, show, unmount } from "../test-support.tsx";
import { RunCanvas } from "./run-canvas.tsx";
import { runCanvasOf } from "./run-canvas-service.tsx";

afterEach(unmount);

const runs = memoryRuns().source;

/** The row Runs hands over: only what the canvas reads is real. */
const rowOf = (standing: RunRow["standing"]) =>
  ({
    id: "run_mfx3k2a1_01jd8q",
    shortId: "01jd8q",
    hubId: "acme",
    workflowId: "reply",
    workflow: "Support reply",
    standing,
  }) as RunRow;

const runIn = (state: string) => ({
  summary: runSummary({ state, statesVisited: ["start", state] }),
});

const dots = (page: HTMLElement) =>
  [...page.querySelectorAll("button[data-step]")].map((card) => [
    card.getAttribute("data-step"),
    card.querySelector("[data-testid=status-dot]")?.getAttribute("data-mark") ?? null,
  ]);

verifies("workflows.canvas.run-canvas", () => {
  it("draws the run's path, its dots and the light, with no toolbar", async () => {
    const { host } = memoryHost([], [], [reply]);
    const page = await show(
      <RunCanvas host={host} source={runs} row={rowOf("running")} run={runIn("write")} />,
    );
    expect(dots(page)).toEqual([
      ["start", "done"],
      ["write", "running"],
      ["done", null],
    ]);
    expect(page.querySelectorAll("[data-taken]")).toHaveLength(1);
    expect(page.querySelectorAll("[data-testid=point-of-light]")).toHaveLength(1);
    expect(page.querySelector("[role=group][aria-label='Flow tools']")).toBeNull();
  });

  it("rings the step a failed run ended in, with no light", async () => {
    const { host } = memoryHost([], [], [reply]);
    const page = await show(
      <RunCanvas host={host} source={runs} row={rowOf("failed")} run={runIn("write")} />,
    );
    expect(page.querySelector("button[data-step=write]")?.textContent).toContain("Failed");
    expect(page.querySelector("[data-testid=point-of-light]")).toBeNull();
  });

  it("picks the step Runs picked, and tells Runs of a card picked on the canvas", async () => {
    const { host } = memoryHost([], [], [reply]);
    const picked: string[] = [];
    const page = await show(
      <RunCanvas
        host={host}
        source={runs}
        row={rowOf("running")}
        run={runIn("write")}
        selectedStepId="start"
        onStep={(step) => picked.push(step)}
      />,
    );
    const card = (step: string) => page.querySelector(`button[data-step=${step}]`);
    expect(card("start")?.getAttribute("aria-pressed")).toBe("true");
    await act(async () => (card("write") as HTMLButtonElement).click());
    expect(picked).toEqual(["write"]);
  });

  it("follows Runs' pick without taking focus from where it is", async () => {
    const { host } = memoryHost([], [], [reply]);
    const Picker = () => {
      const [pick, setPick] = useState<string>();
      return (
        <>
          <button type="button" onClick={() => setPick("write")}>
            Pick Write
          </button>
          <RunCanvas
            host={host}
            source={runs}
            row={rowOf("running")}
            run={runIn("write")}
            selectedStepId={pick}
          />
        </>
      );
    };
    const page = await show(<Picker />);
    const outside = [...page.querySelectorAll("button")].find(
      (button) => button.textContent === "Pick Write",
    );
    act(() => outside?.focus());
    await act(async () => outside?.click());
    expect(page.querySelector("button[data-step=write]")?.getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(document.activeElement).toBe(outside);
  });

  it("says why the workflow couldn't be read, with Try again", async () => {
    const { host } = memoryHost([], [], [], [], {
      read: async () => {
        throw new KindedError("not_found", "This workflow isn't there.");
      },
    });
    const page = await show(
      <RunCanvas host={host} source={runs} row={rowOf("running")} run={runIn("write")} />,
    );
    expect(page.textContent).toContain("Couldn't load this workflow");
    expect(page.textContent).toContain("This workflow isn't there.");
    expect(page.textContent).toContain("Try again");
  });

  it("is what the service draws for Runs", async () => {
    const { host } = memoryHost([], [], [reply]);
    // The service loads the canvas lazily; once the module is in, the lazy part resolves at once.
    await import("./run-canvas.tsx");
    const canvas = runCanvasOf(host, runs);
    const page = await show(canvas.render({ row: rowOf("running"), run: runIn("write") }));
    await act(async () => {});
    expect(dots(page)).toContainEqual(["write", "running"]);
  });
});
