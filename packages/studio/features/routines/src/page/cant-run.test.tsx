// @vitest-environment jsdom
import type { SandboxStartResult } from "@halonicjs/app";
import { KindedError } from "@halonicjs/std";
import { createToastStore, PresentationProvider, ToastStoreProvider } from "@halonicjs/studio-kit";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { agentCantRunWords, type RoutinesHost, type RoutineView } from "../api.ts";
import { buttonNamed, show, unmount } from "../test-support.tsx";
import { daily, hostReading, runNowButton } from "./page.test-helper.tsx";
import { RoutineScreen } from "./routine-page.tsx";

afterEach(unmount);

/** Acme's *Daily summary*, whose workflow runs an agent in Claude Code unless told otherwise. */
const dailySummary: RoutineView = { ...daily, name: "Daily summary", startsProgram: true };

const refused: SandboxStartResult = { ok: false, reason: "bubblewrap-missing" };

async function open(
  options: {
    readonly routine?: RoutineView;
    readonly answers?: SandboxStartResult[];
    /** Answers the check with this promise instead, so a test can look before it answers. */
    readonly pending?: Promise<SandboxStartResult>;
    readonly phone?: boolean;
  } = {},
) {
  const answers = [...(options.answers ?? [refused])];
  const check = vi.fn(
    async () =>
      options.pending ??
      ((answers.length > 1 ? answers.shift() : answers[0]) as SandboxStartResult),
  );
  const runNow = vi.fn(async () => ({ started: true, runId: "run_1", shortId: "abc123" }) as const);
  const { host } = hostReading(() => options.routine ?? dailySummary);
  const announce = vi.fn();
  const page = await show(
    <PresentationProvider presentation={options.phone ? "phone" : "desktop"}>
      <RoutineScreen
        host={{ ...host, runNow } as RoutinesHost}
        hubId="acme"
        id="daily"
        announce={announce}
        sandboxStartCheck={{ check }}
      />
    </PresentationProvider>,
  );
  await act(async () => {});
  return { page, check, runNow, announce };
}

const firstLine = "Daily summary can't run: the sandbox can't start on this computer.";

verifies("routines.page.cant-run", () => {
  it("makes Run now unavailable but focusable, described by the Callout's first line", async () => {
    const { page, runNow } = await open();
    const button = runNowButton(page) as HTMLButtonElement;
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.disabled).toBe(false);
    expect(
      document.getElementById(button.getAttribute("aria-describedby") ?? "")?.textContent,
    ).toBe(firstLine);
    await act(async () => button.click());
    expect(runNow).not.toHaveBeenCalled();
  });

  it("shows the Callout on the Schedule and Runs views, and the routine stays on", async () => {
    const { page } = await open();
    expect(page.textContent).toContain(firstLine);
    expect(page.textContent).not.toContain("Off ·");
    const runsTab = [...page.querySelectorAll("[role='tab']")].find((tab) =>
      tab.textContent?.startsWith("Runs"),
    ) as HTMLElement;
    await act(async () => runsTab.click());
    expect(page.textContent).toContain(firstLine);
  });

  it("offers no way to run without the sandbox (J)", async () => {
    const { page } = await open();
    expect(page.textContent).not.toMatch(/run anyway|skip the sandbox|continue without/i);
    const calloutControls = [
      ...page.querySelectorAll(".bg-warning-soft button, .bg-warning-soft a"),
    ];
    expect(calloutControls.map((control) => control.textContent?.trim())).toEqual([
      expect.stringContaining("Check again"),
      expect.stringContaining("How to install bubblewrap"),
    ]);
  });

  it("keeps Run now on until the check answers; a press waits, busy, then starts by itself", async () => {
    let answer: (result: SandboxStartResult) => void = () => {};
    const pending = new Promise<SandboxStartResult>((resolve) => {
      answer = resolve;
    });
    const { page, runNow, announce } = await open({ pending });
    expect(runNowButton(page)?.hasAttribute("aria-disabled")).toBe(false);
    await act(async () => runNowButton(page)?.click());
    await act(async () => runNowButton(page)?.click());
    expect(runNowButton(page)?.getAttribute("aria-busy")).toBe("true");
    expect(runNow).not.toHaveBeenCalled();
    await act(async () => answer({ ok: true }));
    expect(runNow).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith("Runs are ready. Starting now.");
  });

  it("starts nothing from a waiting press when the check refuses, and focuses the Callout", async () => {
    let answer: (result: SandboxStartResult) => void = () => {};
    const pending = new Promise<SandboxStartResult>((resolve) => {
      answer = resolve;
    });
    const { page, runNow } = await open({ pending });
    await act(async () => runNowButton(page)?.click());
    await act(async () => answer(refused));
    expect(runNow).not.toHaveBeenCalled();
    expect(document.activeElement?.textContent).toBe(firstLine);
  });

  it("keeps Run now unavailable and focusable on a phone", async () => {
    const { page } = await open({ phone: true });
    expect(runNowButton(page)?.getAttribute("aria-disabled")).toBe("true");
  });

  it("gives Run now the focus once Check again finds the sandbox ready", async () => {
    const { page, announce } = await open({ answers: [refused, { ok: true }] });
    await act(async () => buttonNamed(page, "Check again")?.click());
    const button = runNowButton(page) as HTMLButtonElement;
    expect(button.hasAttribute("aria-disabled")).toBe(false);
    expect(document.activeElement).toBe(button);
    expect(page.textContent).not.toContain(firstLine);
    expect(announce).toHaveBeenCalledWith("The sandbox works now. You can run Daily summary.");
  });

  it("doesn't check a routine whose target starts no program", async () => {
    const { page, check } = await open({ routine: { ...dailySummary, startsProgram: false } });
    expect(check).not.toHaveBeenCalled();
    expect(page.textContent).not.toContain(firstLine);
    expect(runNowButton(page)?.hasAttribute("aria-disabled")).toBe(false);
  });

  it("gives an agent routine the reason an agent can't run on its own, not the sandbox's", async () => {
    // The host reads an agent target as starting no program while agent runs aren't built
    // (HAL-14848), even in Codex, and Run now is unavailable for the agent notice's reason
    // (HAL-17816), which starts with the New routine dialog's words.
    const analyst: RoutineView = {
      ...dailySummary,
      targetName: "Analyst",
      target: { kind: "agent", hubId: "acme", id: "analyst", prompt: "Write the report." },
      startsProgram: false,
    };
    const check = vi.fn(async () => refused);
    // The desktop host's `WindowCantStart`: an `unavailable` error with the window's own words.
    const runNow = vi.fn(async () => {
      throw new KindedError("unavailable", agentCantRunWords.line);
    });
    const toasts = createToastStore();
    const { host } = hostReading(() => analyst);
    const page = await show(
      <ToastStoreProvider store={toasts}>
        <RoutineScreen
          host={{ ...host, runNow } as RoutinesHost}
          hubId="acme"
          id="daily"
          announce={() => {}}
          sandboxStartCheck={{ check }}
        />
      </ToastStoreProvider>,
    );
    await act(async () => {});
    expect(check).not.toHaveBeenCalled();
    expect(page.textContent).not.toContain(firstLine);

    const button = runNowButton(page);
    await act(async () => button?.click());
    expect(runNow).not.toHaveBeenCalled();
    expect(
      document.getElementById(button?.getAttribute("aria-describedby") ?? "")?.textContent,
    ).toContain(agentCantRunWords.why);
  });
});
