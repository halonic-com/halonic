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
  fake = fakeSource([needsYou, running], { [running.id]: log }),
) {
  const { canvas, given } = fakeCanvas();
  const close = vi.fn();
  const root = render(
    <RunPaneClose close={close}>
      <RunCanvasView
        list={new RunsList(fake.source)}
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
  return { root, given, close, fake };
}

/** The docked Every step's row of a step, by its entry id ("step-1" is Classify). */
const dockedRow = (root: HTMLElement, entryId: string) =>
  root.querySelector<HTMLElement>(`aside tr[data-row-id="${entryId}"] [role=gridcell]`);

/** The pane's side column as shown: the docked card, or the step panel in its place. */
const shownAside = (root: HTMLElement) =>
  [...root.querySelectorAll("aside")].find((aside) => !aside.hidden);

const closeStep = (root: HTMLElement) =>
  root.querySelector<HTMLButtonElement>("button[aria-label='Close Classify']");

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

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
    expect(strip?.textContent).toContain("Waiting for your approval.");
    const review = buttonNamed(root, "Review in Inbox");
    expect(review?.className).toContain("bg-primary");
    // Heard with the strip's sentence.
    const sentence = document.getElementById(review?.getAttribute("aria-describedby") ?? "");
    expect(sentence?.textContent).toContain("Waiting for your approval.");
    await act(async () => review?.click());
    expect(reviewInInbox).toHaveBeenCalledOnce();
  });

  it("says under the header why a catch-up run started late", async () => {
    const caughtUp = summaryWith({
      id: "run_c_5t8w2q",
      startedAt: new Date(2026, 10, 9, 8, 12).toISOString(),
      trigger: {
        type: "schedule",
        routineId: "@workspace/daily",
        at: new Date(2026, 10, 9, 7, 30).toISOString(),
        catchUp: { skipped: 0 },
      },
    });
    const { root } = await openOnCanvas(caughtUp.id, {}, fakeSource([caughtUp]));
    expect(root.textContent).toContain(
      "Started at 08:12 to catch up. It was planned for 07:30 while Halonic was closed or asleep.",
    );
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
    expect(shownAside(root)?.querySelector("h2")?.textContent).toBe("Classify");
  });

  it("opens a step picked in Every step in the card's place, and picks it on the canvas", async () => {
    const { root } = await openOnCanvas(running.id);
    await act(async () => dockedRow(root, "step-1")?.click());
    const panel = shownAside(root);
    expect(panel?.querySelector("h2")?.textContent).toBe("Classify");
    expect(root.querySelector("[data-testid=canvas]")?.getAttribute("data-picked")).toBe(
      "classify",
    );
    // The panel fills the card's column and scrolls inside it, not with the pane.
    expect(panel?.parentElement?.className).toContain("min-h-0");
    expect(panel?.parentElement?.className).not.toContain("self-start");
  });

  it("lines the rows up with the card's text, the time ending the meta line", async () => {
    const { root } = await openOnCanvas(running.id);
    const list = root.querySelector("aside table[aria-label='Every step']");
    expect(list?.closest("div.-mx-4")).not.toBeNull();
    expect(dockedRow(root, "step-0")?.textContent).toContain("10:40");
    expect(list?.querySelectorAll("col")).toHaveLength(1);
  });

  it("shows the run log in the card with no box and no second heading", async () => {
    const { root } = await openOnCanvas(running.id);
    await act(async () => buttonNamed(root, "Show the run log")?.click());
    const card = shownAside(root);
    expect(card?.querySelector("ol[aria-label]")).not.toBeNull();
    expect(
      [...(card?.querySelectorAll("h2, h3") ?? [])].map((heading) => heading.textContent),
    ).toEqual(["Every step", "Details"]);
    expect(card?.querySelector(".rounded-md.border")).toBeNull();
  });

  it("puts the workflow's tile in the header and a hairline under a banner", async () => {
    const { root } = await openOnCanvas(needsYou.id);
    const header = root.querySelector("header");
    expect(header?.textContent).not.toContain("SR");
    expect(header?.querySelector("[data-place-icon=workflows]")).not.toBeNull();
    const failed = summaryWith({
      id: "run_f_2k8m4p",
      status: "failed",
      reason: "model-unreachable",
      endedAt: mondayMorning.toISOString(),
    });
    unmountAll();
    const { root: page } = await openOnCanvas(failed.id, {}, fakeSource([failed]));
    // A failed run's banner is a strip with its own hairline (`runs.run-canvas-looks`).
    const banner = page.querySelector("section[aria-label].bg-danger-soft");
    expect(banner?.className).toContain("border-b");
  });

  it("gives focus back to the Every step row or the canvas card that opened a step", async () => {
    const { root } = await openOnCanvas(running.id);
    const row = dockedRow(root, "step-1");
    act(() => row?.focus());
    await act(async () => row?.click());
    await act(async () => closeStep(root)?.click());
    expect(document.activeElement).toBe(dockedRow(root, "step-1"));

    const card = buttonNamed(root, "classify card");
    act(() => card?.focus());
    await act(async () => card?.click());
    await act(async () => closeStep(root)?.click());
    expect(document.activeElement).toBe(card);
  });

  it("leaves focus where it is when the run shows, also after loading", async () => {
    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();
    const late = fakeSource([], { [running.id]: log });
    const { root } = await openOnCanvas(running.id, {}, late);
    expect(document.activeElement).toBe(outside);
    late.change([running]);
    await settle();
    expect(root.querySelector("aside h2")?.textContent).toBe("Every step");
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it("has the run's h1, which takes focus when a status change takes the focused button", async () => {
    const { root, fake } = await openOnCanvas(needsYou.id, { reviewInInbox: vi.fn() });
    const heading = root.querySelector("h1");
    expect(heading?.textContent).toBe("Run 01jd8q");
    act(() => buttonNamed(root, "Review in Inbox")?.focus());
    fake.change([{ ...needsYou, approvals: [] }, running]);
    await settle();
    expect(buttonNamed(root, "Review in Inbox")).toBeUndefined();
    expect(document.activeElement).toBe(heading);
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
