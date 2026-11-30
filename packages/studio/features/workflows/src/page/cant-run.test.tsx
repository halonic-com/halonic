// @vitest-environment jsdom
import type { SandboxStartResult } from "@halonicjs/app";
import { PresentationProvider } from "@halonicjs/studio-kit";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { StartRefusal, WorkflowStep, WorkflowView } from "../api.ts";
import { buttonNamed, memoryHost, memoryRuns, show, unmount } from "../test-support.tsx";
import { WorkflowScreen } from "./workflow-page.tsx";

afterEach(unmount);

const writer = { agent: "writer", agentName: "Writer", harness: "claude-code" } as const;

/** Acme's *Support reply*, whose `draft` runs `writer` in Claude Code unless `steps` says otherwise. */
function reply(steps?: readonly WorkflowStep[]): WorkflowView {
  return {
    hubId: "acme",
    id: "reply",
    name: "Support reply",
    initial: "read",
    steps: steps ?? [
      { id: "read", type: "task", agent: "sorter" },
      { id: "draft", type: "task", agent: "writer", program: writer },
      { id: "done", type: "final" },
    ],
    arrows: [],
    layout: {},
  };
}

const bubblewrapMissing: SandboxStartResult = { ok: false, reason: "bubblewrap-missing" };

async function open(
  options: {
    readonly workflow?: WorkflowView;
    readonly answers?: SandboxStartResult[];
    /** Answers the check with this promise instead, so a test can open the start card first. */
    readonly pending?: Promise<SandboxStartResult>;
    readonly phone?: boolean;
    readonly openAgent?: (id: string) => void;
    readonly announce?: (line: string) => void;
    readonly startRefusal?: StartRefusal;
  } = {},
) {
  const answers = [...(options.answers ?? [bubblewrapMissing])];
  const check = vi.fn(
    async () =>
      options.pending ??
      ((answers.length > 1 ? answers.shift() : answers[0]) as SandboxStartResult),
  );
  // A list the test may change, so the workflow can gain a program step while the page is open.
  const views = [options.workflow ?? reply()];
  const { host, change } = memoryHost([], [], views, [], {
    startRun: async () => ({ runId: "run_mfx3k2a1_01jd8q" }),
    ...(options.startRefusal && { startRefusal: async () => options.startRefusal }),
  });
  const page = await show(
    <PresentationProvider presentation={options.phone ? "phone" : "desktop"}>
      <WorkflowScreen
        host={host}
        runs={memoryRuns().source}
        hubId="acme"
        id="reply"
        sandboxStartCheck={{ check }}
        {...(options.openAgent && { openAgent: options.openAgent })}
        {...(options.announce && { announce: options.announce })}
      />
    </PresentationProvider>,
  );
  await act(async () => {});
  const edit = async (workflow: WorkflowView) => {
    views[0] = workflow;
    await act(async () => change([]));
  };
  return { page, check, edit };
}

const firstLine = "Support reply can't run: the sandbox can't start on this computer.";

/** The page's Run button: named exactly "Run", unlike the Runs tab. */
const runOf = (page: HTMLElement) =>
  [...page.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Run");

verifies("workflows.page.cant-run", () => {
  it("makes Run unavailable but focusable, described by the Callout's first line", async () => {
    const { page } = await open();
    const run = runOf(page) as HTMLButtonElement;
    expect(run.getAttribute("aria-disabled")).toBe("true");
    expect(run.disabled).toBe(false);
    expect(document.getElementById(run.getAttribute("aria-describedby") ?? "")?.textContent).toBe(
      firstLine,
    );
    act(() => run.click());
    expect(page.textContent).not.toContain("START A RUN");
  });

  it("is described by both first lines when the files also say Studio can't start the run", async () => {
    const reason = "Writer uses a connector, which Studio can't start yet.";
    const { page } = await open({
      startRefusal: {
        reason,
        fix: "To start it, run this in a terminal:",
        command: "halonic run reply",
      },
    });
    const run = runOf(page) as HTMLButtonElement;
    expect(run.getAttribute("aria-disabled")).toBe("true");
    const described = (run.getAttribute("aria-describedby") ?? "")
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent);
    expect(described[0]).toBe(firstLine);
    expect(described[1]).toContain(reason);
  });

  it("makes an open start card's Start run unavailable too, keeping its input, once the check refuses", async () => {
    let answer: (result: SandboxStartResult) => void = () => {};
    const pending = new Promise<SandboxStartResult>((resolve) => {
      answer = resolve;
    });
    // No step starts a program yet, so Run opens the card without a check.
    const noProgram = reply([
      { id: "read", type: "task", agent: "sorter" },
      { id: "done", type: "final" },
    ]);
    const { page, edit } = await open({ workflow: noProgram, pending });
    act(() => runOf(page)?.click());
    const start = () => buttonNamed(page, "Start run") as HTMLButtonElement;
    expect(start().hasAttribute("aria-disabled")).toBe(false);
    const describedBy = () =>
      document.getElementById(start().getAttribute("aria-describedby") ?? "")?.textContent;
    await edit(reply());
    // While the check runs, Start run stays on: a press would wait for it (HAL-21951).
    expect(start().hasAttribute("aria-disabled")).toBe(false);
    await act(async () => answer(bubblewrapMissing));
    expect(page.textContent).toContain("START A RUN");
    expect(start().getAttribute("aria-disabled")).toBe("true");
    expect(start().disabled).toBe(false);
    expect(describedBy()).toBe(firstLine);
    await act(async () => start().click());
    expect(page.textContent).not.toContain("Run started");
    expect(page.querySelector("textarea")?.value).toBe("{}");
  });

  it("keeps Run on until the check answers; Start run waits, busy, then starts by itself", async () => {
    let answer: (result: SandboxStartResult) => void = () => {};
    const pending = new Promise<SandboxStartResult>((resolve) => {
      answer = resolve;
    });
    const announce = vi.fn();
    const { page } = await open({ pending, announce });
    expect(runOf(page)?.hasAttribute("aria-disabled")).toBe(false);
    expect(page.textContent).not.toContain(firstLine);
    act(() => runOf(page)?.click());
    const start = () => buttonNamed(page, "Start run") as HTMLButtonElement;
    await act(async () => start().click());
    expect(start().getAttribute("aria-busy")).toBe("true");
    expect(page.querySelector("textarea")?.readOnly).toBe(true);
    expect(page.textContent).not.toContain("Run started");
    await act(async () => answer({ ok: true }));
    expect(announce).toHaveBeenCalledWith("Runs are ready. Starting now.");
    expect(page.textContent).not.toContain("START A RUN");
  });

  it("starts nothing from a waiting Start run when the check refuses, and focuses the Callout", async () => {
    let answer: (result: SandboxStartResult) => void = () => {};
    const pending = new Promise<SandboxStartResult>((resolve) => {
      answer = resolve;
    });
    const { page } = await open({ pending });
    act(() => runOf(page)?.click());
    await act(async () => buttonNamed(page, "Start run")?.click());
    await act(async () => answer(bubblewrapMissing));
    expect(page.textContent).toContain("START A RUN");
    expect(document.activeElement?.textContent).toBe(firstLine);
  });

  it("ends with the step, its program and the agent's settings, which open the agent", async () => {
    const openAgent = vi.fn();
    const { page } = await open({ openAgent });
    expect(page.textContent).toContain(
      "The step Draft uses Claude Code. To run Writer without the sandbox, change it in Writer's settings ›",
    );
    act(() => buttonNamed(page, "Writer's settings")?.click());
    expect(openAgent).toHaveBeenCalledWith("writer");
  });

  it("counts the other steps that use a program", async () => {
    const { page } = await open({
      workflow: reply([
        { id: "draft", type: "task", agent: "writer", program: writer },
        { id: "check", type: "parallel", program: { ...writer, harness: "codex" } },
        { id: "send", type: "task", agent: "writer", program: writer },
      ]),
    });
    expect(page.textContent).toContain("The step Draft and 2 other steps use a program.");
  });

  it("shows the same Callout on the Flow, Configuration and Runs tabs", async () => {
    const { page } = await open();
    for (const tab of ["Configuration", "Runs", "Flow"]) {
      const button = [...page.querySelectorAll("[role='tab']")].find((one) =>
        one.textContent?.startsWith(tab),
      ) as HTMLElement;
      await act(async () => button.click());
      expect(page.textContent).toContain(firstLine);
    }
  });

  it("Run is unavailable on a phone too, and the Callout says to use the computer with no link", async () => {
    const { page } = await open({ phone: true, openAgent: vi.fn() });
    const run = runOf(page) as HTMLButtonElement;
    expect(run.getAttribute("aria-disabled")).toBe("true");
    expect(run.disabled).toBe(false);
    expect(document.getElementById(run.getAttribute("aria-describedby") ?? "")?.textContent).toBe(
      firstLine,
    );
    expect(page.textContent).toContain("To change where Writer runs, use your computer.");
    expect(buttonNamed(page, "Writer's settings")).toBeUndefined();
  });

  it("offers no way to run without the sandbox anywhere on the page (J)", async () => {
    const { page } = await open({ openAgent: vi.fn() });
    expect(page.textContent).not.toMatch(/run anyway|skip the sandbox|continue without/i);
    const calloutControls = [
      ...page.querySelectorAll(".bg-warning-soft button, .bg-warning-soft a"),
    ];
    expect(calloutControls.map((control) => control.textContent?.trim())).toEqual([
      expect.stringContaining("Check again"),
      expect.stringContaining("How to install bubblewrap"),
      "Writer's settings ›",
    ]);
  });

  it("moves focus to Run, now enabled, once Check again finds the sandbox ready", async () => {
    const announce = vi.fn();
    const { page } = await open({ answers: [bubblewrapMissing, { ok: true }], announce });
    await act(async () => buttonNamed(page, "Check again")?.click());
    const run = runOf(page) as HTMLButtonElement;
    expect(run.hasAttribute("aria-disabled")).toBe(false);
    expect(document.activeElement).toBe(run);
    expect(page.textContent).not.toContain(firstLine);
    expect(announce).toHaveBeenCalledWith("The sandbox works now. You can run Support reply.");
  });

  it("doesn't check a workflow none of whose steps starts a program", async () => {
    const { page, check } = await open({
      workflow: reply([{ id: "read", type: "task", agent: "sorter" }]),
    });
    expect(check).not.toHaveBeenCalled();
    expect(page.textContent).not.toContain(firstLine);
    expect(runOf(page)?.hasAttribute("aria-disabled")).toBe(false);
  });
});
