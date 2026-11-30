// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AgentSandboxHost, RuntimeUpdateFacts } from "../api.ts";
import { click } from "../test-support/controls.ts";
import { fakeModal, restoreModal } from "../test-support/modal.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { AgentSandboxHostView } from "./agent-sandbox-section.tsx";

beforeEach(fakeModal);
afterEach(() => {
  unmountAll();
  restoreModal();
});

const RUNNING_LINE =
  "The sandbox hasn't updated yet. Agents run on its current version until it does.";
const STOPPED_LINE = "The sandbox hasn't updated yet. Agents can't run until it does.";

/** A ready host whose runtime update says `update`, and whose **Try again** answers `retries` in turn. */
function hostWith(update: RuntimeUpdateFacts | null, ...retries: (RuntimeUpdateFacts | Error)[]) {
  const checks = vi.fn(async () => ({ state: "ready", checkedAt: "2026-11-09T09:12:00" }) as const);
  const retryRuntimeUpdate = vi.fn(async () => {
    const answer = retries.shift() ?? null;
    if (answer instanceof Error) throw answer;
    return answer;
  });
  const host = {
    available: true,
    check: checks,
    running: async () => null,
    setUp: async () => null,
    remove: async () => null,
    follow: async () => null,
    runtimeUpdate: vi.fn(async () => update),
    retryRuntimeUpdate,
  } satisfies AgentSandboxHost;
  return { host, checks, retryRuntimeUpdate };
}

async function section(host: AgentSandboxHost, announce: (line: string) => void = () => {}) {
  const view = render(<AgentSandboxHostView host={host} place="app" announce={announce} />);
  await act(async () => {});
  return view;
}

function retryButton(view: HTMLElement): HTMLButtonElement {
  const button = [...view.querySelectorAll("button")].find((each) =>
    each.textContent?.startsWith("Try again"),
  );
  if (button === undefined) throw new Error(`No Try again in: ${view.textContent}`);
  return button;
}

verifies("settings.agent-sandbox-update-waiting", () => {
  it("shows nothing when the update doesn't wait, or the host can't say", async () => {
    const { host } = hostWith({ waiting: false, hostStopped: false });
    expect((await section(host)).textContent).not.toContain("hasn't updated yet");
    const { host: none } = hostWith(null);
    expect((await section(none)).textContent).not.toContain("hasn't updated yet");
  });

  it("says agents still run when the sandbox started on its current runtime", async () => {
    const { host } = hostWith({ waiting: true, hostStopped: false });
    const view = await section(host);
    expect(view.textContent).toContain(RUNNING_LINE);
    expect(retryButton(view)).toBeDefined();
  });

  it("says agents can't run when the runtime is too old to start on", async () => {
    const { host } = hostWith({ waiting: true, hostStopped: true });
    expect((await section(host)).textContent).toContain(STOPPED_LINE);
  });

  it("runs the update again on Try again, then checks the sandbox again once it updated", async () => {
    const { host, checks, retryRuntimeUpdate } = hostWith(
      { waiting: true, hostStopped: true },
      { waiting: false, hostStopped: false },
    );
    const lines: string[] = [];
    const view = await section(host, (line) => lines.push(line));
    const checksBefore = checks.mock.calls.length;
    await click(retryButton(view));
    await act(async () => {});
    expect(retryRuntimeUpdate).toHaveBeenCalledTimes(1);
    expect(view.textContent).not.toContain("hasn't updated yet");
    expect(lines).toContain("Sandbox updated.");
    expect(checks.mock.calls.length).toBeGreaterThan(checksBefore);
  });

  it("moves the focus to the section's heading once Try again updated the sandbox", async () => {
    const { host } = hostWith(
      { waiting: true, hostStopped: true },
      { waiting: false, hostStopped: false },
    );
    const view = render(
      // The settings container's section, which names the view.
      <section aria-labelledby="agent-sandbox">
        <h3 id="agent-sandbox" tabIndex={-1}>
          Agent sandbox
        </h3>
        <AgentSandboxHostView host={host} place="app" announce={() => {}} />
      </section>,
    );
    await act(async () => {});
    const again = retryButton(view);
    again.focus();
    await click(again);
    await act(async () => {});
    expect(view.textContent).not.toContain("hasn't updated yet");
    expect(document.activeElement?.id).toBe("agent-sandbox");
  });

  it("keeps the Callout and its line when Try again still waits or fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { host } = hostWith(
      { waiting: true, hostStopped: true },
      { waiting: true, hostStopped: true },
      new Error("offline"),
    );
    const lines: string[] = [];
    const view = await section(host, (line) => lines.push(line));
    await click(retryButton(view));
    await act(async () => {});
    expect(view.textContent).toContain(STOPPED_LINE);
    await click(retryButton(view));
    await act(async () => {});
    expect(view.textContent).toContain(STOPPED_LINE);
    expect(lines).toEqual([
      "The sandbox still hasn't updated.",
      "The sandbox still hasn't updated.",
    ]);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("reads the update without starting anything", async () => {
    const { host, retryRuntimeUpdate } = hostWith({ waiting: true, hostStopped: false });
    await section(host);
    expect(host.runtimeUpdate).toHaveBeenCalledTimes(1);
    expect(retryRuntimeUpdate).not.toHaveBeenCalled();
  });
});
