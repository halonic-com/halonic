// @vitest-environment jsdom

import { WorkspaceUntrusted } from "@halonicjs/studio-shell";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { DamagedRunLog, RunCanvasService } from "../api.ts";
import { runsFeature } from "../feature.ts";
import { RunsList } from "../runs-list.ts";
import { fakeSource } from "../source.test-helper.ts";
import { approvalAt, mondayMorning, summaryWith } from "../summary.test-helper.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { RunCanvasView, useRunCanvas } from "./run-canvas-page.tsx";
import type { RunCanvasHost, RunCanvasProps } from "./run-canvas-service.tsx";
import { RunPaneClose, runCloseWords } from "./run-layout.tsx";
import { entered, logOf } from "./run-log.test-helper.ts";
import type { RunViewProps } from "./run-page-props.ts";

afterEach(unmountAll);

const needsYou = summaryWith({ id: "run_b_01jd8q", approvals: [approvalAt(1)] });
const running = summaryWith({ id: "run_a_7k2m9p" });
const log = logOf(running.id, [
  [0, entered("read")],
  [1, entered("classify")],
  [2, entered("draft")],
]);

/** A canvas that draws a button per step it is told of, and keeps the props it was given. */
function fakeCanvas() {
  const given: RunCanvasProps[] = [];
  const canvas: RunCanvasHost = {
    render: (props) => {
      given.push(props);
      return (
        <div data-testid="canvas" data-picked={props.selectedStepId ?? ""}>
          <button type="button" onClick={() => props.onStep?.("classify")}>
            classify card
          </button>
        </div>
      );
    },
  };
  return { canvas, given };
}

async function openOnCanvas(
  runId: string,
  props: Partial<RunViewProps> = {},
  { source } = fakeSource([needsYou, running], { [running.id]: log }),
) {
  const { canvas, given } = fakeCanvas();
  const close = vi.fn();
  const root = render(
    <RunPaneClose close={close}>
      <RunCanvasView
        list={new RunsList(source)}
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
  return { root, given, close };
}

const buttonNamed = (root: HTMLElement, name: string) =>
  [...root.querySelectorAll("button")].find((one) => one.textContent?.trim() === name);

verifies("runs.run-canvas", () => {
  it("heads the pane with what ran, the run's line, its chip and ✕", async () => {
    const { root, close } = await openOnCanvas(needsYou.id);
    const header = root.querySelector("header");
    expect(header?.querySelector("h2")?.textContent).toBe("Support reply");
    expect(header?.textContent).toContain("Run 01jd8q · ");
    expect(header?.textContent).toContain("Needs you");
    await act(async () =>
      root.querySelector<HTMLButtonElement>(`[aria-label='${runCloseWords.close}']`)?.click(),
    );
    expect(close).toHaveBeenCalledOnce();
  });

  it("shows a waiting run's banner as a strip with Review in Inbox filled", async () => {
    const reviewInInbox = vi.fn();
    const { root } = await openOnCanvas(needsYou.id, { reviewInInbox });
    const strip = root.querySelector("section.bg-warning-soft");
    expect(strip?.textContent).toContain("Review in Inbox");
    const review = buttonNamed(root, "Review in Inbox");
    expect(review?.className).toContain("bg-primary");
    await act(async () => review?.click());
    expect(reviewInInbox).toHaveBeenCalledOnce();
  });

  it("keeps a damaged log's banner under the strip", async () => {
    const fake = fakeSource([needsYou]);
    fake.failLog(new DamagedRunLog(212, []));
    const { root } = await openOnCanvas(needsYou.id, {}, fake);
    expect(root.querySelector("section.bg-warning-soft")).not.toBeNull();
    expect(root.querySelector('section[aria-label="Damaged run log"]')?.textContent).toContain(
      "Line 212 is damaged.",
    );
  });

  it("gives Run again focus once the person trusts the workspace from its refusal", async () => {
    const untrusted = () => {
      throw new WorkspaceUntrusted("This workspace isn't trusted yet, so nothing was started.");
    };
    const ended = { status: "failed", endedAt: mondayMorning.toISOString() } as const;
    // The failed banner's Run again, or the header's when the banner has none.
    for (const [summary, inHeader] of [
      [summaryWith({ id: "run_f", reason: "model-unreachable", ...ended }), false],
      [summaryWith({ id: "run_g", reason: "budget", ...ended }), true],
    ] as const) {
      const started = logOf(summary.id, [[0, entered("draft")]]).map((event) =>
        event.type === "run.started" ? { ...event, input: { message: "Hi" } } : event,
      );
      const { root } = await openOnCanvas(
        summary.id,
        {
          openRun: vi.fn(),
          runStart: { startRun: vi.fn(async () => untrusted()), askTrust: async () => "trusted" },
        },
        fakeSource([summary], { [summary.id]: started }),
      );
      await act(async () => buttonNamed(root, "Run again")?.click());
      await act(async () => buttonNamed(root, "Review")?.click());

      expect(root.textContent).not.toContain("Couldn't start the run");
      expect(document.activeElement?.textContent).toBe("Run again");
      expect(root.querySelector("header")?.contains(document.activeElement)).toBe(inHeader);
      unmountAll();
    }
  });

  it("hands the canvas the run and docks Every step and Details beside it", async () => {
    const { root, given } = await openOnCanvas(running.id);
    expect(given.at(-1)?.row).toMatchObject({ hubId: "acme", workflowId: "support-reply" });
    expect(given.at(-1)?.run.summary.id).toBe(running.id);
    const card = root.querySelector("aside, [role=complementary]");
    expect(card?.querySelector("h2")?.textContent).toBe("Every step");
    expect(card?.textContent).toContain("Details");
    expect(buttonNamed(root, "Show the run log")?.className).toContain("text-accent-text");
  });

  it("opens a step picked on the canvas, and picks it there", async () => {
    const { root } = await openOnCanvas(running.id);
    await act(async () => buttonNamed(root, "classify card")?.click());
    expect(root.querySelector("[data-testid=canvas]")?.getAttribute("data-picked")).toBe(
      "classify",
    );
    expect(
      root.querySelector("aside, [role=complementary]")?.querySelector("h2")?.textContent,
    ).not.toBe("Every step");
  });

  it("wants the canvas from Workflows, and runs without it", () => {
    expect(runsFeature.wants).toContain(RunCanvasService);
  });

  it("keeps the run page in a tab, in one pane, and without the canvas", () => {
    const { canvas } = fakeCanvas();
    const seen: (RunCanvasHost | undefined)[] = [];
    const Probe = ({ found }: { readonly found: RunCanvasHost | undefined }) => {
      seen.push(useRunCanvas({ services: { find: () => found } } as never));
      return null;
    };
    render(<Probe found={canvas} />);
    render(
      <RunPaneClose close={undefined}>
        <Probe found={canvas} />
      </RunPaneClose>,
    );
    render(
      <RunPaneClose close={() => {}}>
        <Probe found={undefined} />
      </RunPaneClose>,
    );
    render(
      <RunPaneClose close={() => {}}>
        <Probe found={canvas} />
      </RunPaneClose>,
    );
    expect(seen).toEqual([undefined, undefined, undefined, canvas]);
  });
});
