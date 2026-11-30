// @vitest-environment jsdom
import type { SandboxStartResult } from "@halonicjs/app";
import { Button } from "@halonicjs/studio-kit";
import { verifies } from "@halonicjs/testing-spec";
import { act, useId, useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, unmountAll } from "../test-support/render.tsx";
import { EarlyPressLine } from "./early-press-line.tsx";
import { SandboxCantRunCallout } from "./sandbox-cant-run-callout.tsx";
import { type EarlyPress, useEarlyPress } from "./use-early-press.tsx";
import { useSandboxStart } from "./use-sandbox-start.ts";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  unmountAll();
  vi.useRealTimers();
});

/** A page whose Run starts a run with what the input field holds at the press. */
function Page({
  answer,
  run,
  announce,
  keepPress,
}: {
  readonly answer: Promise<SandboxStartResult>;
  readonly run: (input: string) => void;
  readonly announce?: (line: string) => void;
  /** Gets each `press` drawn before the check answered, for a press made from such a render. */
  readonly keepPress?: (press: EarlyPress["press"]) => void;
}) {
  const [check] = useState(() => ({ check: () => answer }));
  const start = useSandboxStart(check, true);
  const cantRunId = useId();
  const early = useEarlyPress(start, { cantRunId, announce });
  if (start.starting) keepPress?.(early.press);
  const [input, setInput] = useState("first");
  return (
    <>
      <Button
        variant="primary"
        busy={early.since !== undefined}
        unavailable={start.blocksRun ? { reason: cantRunId } : undefined}
        onClick={() => early.press(() => run(input))}
      >
        Run
      </Button>
      <button type="button" onClick={() => setInput("changed")}>
        Change input
      </button>
      <EarlyPressLine press={early} />
      <SandboxCantRunCallout name="Support reply" start={start} firstLineId={cantRunId} />
    </>
  );
}

/** A first check that answers only when the test says so. */
function heldCheck() {
  let answer: (result: SandboxStartResult) => void = () => {};
  const promise = new Promise<SandboxStartResult>((resolve) => (answer = resolve));
  return { promise, answer: (result: SandboxStartResult) => act(async () => answer(result)) };
}

const buttonOf = (root: HTMLElement, text: string) =>
  [...root.querySelectorAll("button")].find((one) =>
    one.textContent?.includes(text),
  ) as HTMLButtonElement;

const press = (root: HTMLElement, text: string) => act(async () => buttonOf(root, text).click());

const wait = (ms: number) => act(async () => vi.advanceTimersByTime(ms));

verifies("runs.sandbox-cant-run", () => {
  it("keeps a press, busy, shows the waiting line from 2 s and starts it once the check passes", async () => {
    const check = heldCheck();
    const run = vi.fn();
    const announce = vi.fn();
    const root = render(<Page answer={check.promise} run={run} announce={announce} />);
    await press(root, "Run");
    expect(buttonOf(root, "Run").getAttribute("aria-busy")).toBe("true");
    expect(root.textContent).not.toContain("Getting runs ready…");
    await wait(2_000);
    expect(root.textContent).toContain("Getting runs ready…");
    expect(root.textContent).toContain("2 s");
    await wait(3_000);
    expect(root.textContent).toContain("5 s");
    expect(run).not.toHaveBeenCalled();
    await check.answer({ ok: true });
    expect(run).toHaveBeenCalledWith("first");
    expect(announce).toHaveBeenCalledWith("Runs are ready. Starting now.");
    expect(root.textContent).not.toContain("Getting runs ready…");
  });

  it("keeps one press only, with the input as it was at the press", async () => {
    const check = heldCheck();
    const run = vi.fn();
    const root = render(<Page answer={check.promise} run={run} />);
    await press(root, "Run");
    await press(root, "Change input");
    await press(root, "Run");
    await check.answer({ ok: true });
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith("first");
  });

  it("starts nothing when the check refuses, and moves focus to the Callout", async () => {
    const check = heldCheck();
    const run = vi.fn();
    const root = render(<Page answer={check.promise} run={run} />);
    await press(root, "Run");
    await check.answer({ ok: false, reason: "bubblewrap-missing" });
    expect(run).not.toHaveBeenCalled();
    expect(document.activeElement?.textContent).toBe(
      "Support reply can't run: the sandbox can't start on this computer.",
    );
    expect(root.textContent).not.toContain("Getting runs ready…");
  });

  it("drops the press on Cancel, so nothing starts when the check passes", async () => {
    const check = heldCheck();
    const run = vi.fn();
    const root = render(<Page answer={check.promise} run={run} />);
    await press(root, "Run");
    await wait(2_000);
    await press(root, "Cancel");
    expect(root.textContent).not.toContain("Getting runs ready…");
    await check.answer({ ok: true });
    expect(run).not.toHaveBeenCalled();
  });

  it("drops the press when the person leaves the page", async () => {
    const check = heldCheck();
    const run = vi.fn();
    const root = render(<Page answer={check.promise} run={run} />);
    await press(root, "Run");
    unmountAll();
    await check.answer({ ok: true });
    expect(run).not.toHaveBeenCalled();
  });

  /** A page whose press the test makes later from a render drawn before the check answered. */
  function stalePress(check: ReturnType<typeof heldCheck>, run: (input: string) => void) {
    let kept: EarlyPress["press"] = () => {};
    const root = render(
      <Page answer={check.promise} run={run} keepPress={(press) => (kept = press)} />,
    );
    return { root, press: () => act(async () => kept(() => run("waited"))) };
  }

  it("starts a press made from a render before the check passed, as Try it's after the trust gate", async () => {
    const check = heldCheck();
    const run = vi.fn();
    const { root, press: pressLate } = stalePress(check, run);
    await check.answer({ ok: true });
    await pressLate();
    expect(run).toHaveBeenCalledWith("waited");
    expect(buttonOf(root, "Run").getAttribute("aria-busy")).not.toBe("true");
  });

  it("starts nothing and moves focus to the Callout for a press made from a render before the check refused", async () => {
    const check = heldCheck();
    const run = vi.fn();
    const { root, press: pressLate } = stalePress(check, run);
    await check.answer({ ok: false, reason: "bubblewrap-missing" });
    await pressLate();
    expect(run).not.toHaveBeenCalled();
    expect(buttonOf(root, "Run").getAttribute("aria-busy")).not.toBe("true");
    expect(document.activeElement?.textContent).toBe(
      "Support reply can't run: the sandbox can't start on this computer.",
    );
  });

  it("starts at once once the check has answered", async () => {
    const check = heldCheck();
    const run = vi.fn();
    const root = render(<Page answer={check.promise} run={run} />);
    await check.answer({ ok: true });
    await press(root, "Run");
    expect(run).toHaveBeenCalledWith("first");
  });

  it("starts a waiting press when the check can't run, as nothing is disabled on a guess", async () => {
    let fail: (error: Error) => void = () => {};
    const answer = new Promise<SandboxStartResult>((_, reject) => (fail = reject));
    const run = vi.fn();
    const root = render(<Page answer={answer} run={run} />);
    await press(root, "Run");
    await act(async () => fail(new Error("host gone")));
    expect(run).toHaveBeenCalledWith("first");
  });
});
