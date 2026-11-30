// @vitest-environment jsdom
import type { TeamRun, TeamRunStep, TeamRunSteps, TeamRunStepsQuery } from "@halonicjs/ports";
import type { AgentActivity } from "@halonicjs/studio-services";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { activityWords } from "../activity-words.ts";
import { openChat, openMessenger, press, settle } from "../test-support/page.tsx";
import { unmountAll } from "../test-support/render.tsx";

afterEach(() => {
  vi.useRealTimers();
  unmountAll();
  vi.restoreAllMocks();
  localStorage.clear();
});

/** 14:09 local time. */
const now = () => new Date(2026, 10, 26, 14, 9);
const at = (minute: number) => new Date(2026, 10, 26, 14, minute).toISOString();

const working = { state: "running", startedAt: at(2), lastActivityAt: at(8) } as const;
const ended = { state: "succeeded", startedAt: at(2), finishedAt: at(7) } as const;

const command = (minute: number, text: string, extra: object = {}): TeamRunStep => ({
  kind: "command",
  at: at(minute),
  state: "done",
  command: [{ text }],
  ...extra,
});

const fiveSteps: TeamRunStep[] = [
  { kind: "tool", at: at(2), state: "done", label: "read-file", count: 4 },
  { kind: "hidden-command", at: at(3), state: "done" },
  command(4, "pnpm build", { state: "failed" }),
  {
    kind: "command",
    at: at(5),
    state: "done",
    command: [{ text: "curl -H 'X-Acme-Key: " }, { hidden: true }, { text: "' acme.test" }],
  },
  command(6, "pnpm test", { state: "running" }),
];

/** Liam's chat, his one run in `fields`, and its steps from `answer`. */
async function liamsChat(
  fields: Partial<TeamRun>,
  answer: (query: TeamRunStepsQuery) => Promise<TeamRunSteps | undefined>,
) {
  const messaging = new FakeAgentMessaging({ now });
  const source = messaging.addSource({ label: "Paperclip · Acme" });
  const liam = messaging.addAgent(source.id, { name: "Liam" });
  messaging.addConversation(liam.id, { title: "Reviews" });
  const run: TeamRun = {
    id: "acme:run:3f9c2a77",
    source: source.id,
    agent: liam.id,
    task: { id: "acme:task:9", identifier: "ACME-9", title: "Ship the site" },
    state: "succeeded",
    canStop: false,
    ...fields,
  };
  const runSteps = vi.fn(answer);
  const activity: AgentActivity = {
    runs: vi.fn(async () => [
      { source: source.id, asOf: now().toISOString(), runs: [run], complete: true },
    ]),
    pullRequests: vi.fn(async () => []),
    runSteps,
  };
  const page = await openMessenger(messaging, [], false, now, activity);
  await openChat(page, "Liam");
  await settle();
  return { page, runSteps, source: source.id, activity, run };
}

const answer =
  (steps: readonly TeamRunStep[], readable = true) =>
  async (query: TeamRunStepsQuery): Promise<TeamRunSteps> => ({
    source: query.source,
    run: query.run,
    asOf: now().toISOString(),
    readable,
    steps,
    total: steps.length,
  });

function panel(page: HTMLElement): HTMLElement {
  const aside = page.querySelector<HTMLElement>('aside[id="messenger-activity"]');
  if (aside === null) throw new Error("No activity panel");
  return aside;
}

function buttonNamed(page: HTMLElement, name: string): HTMLButtonElement {
  const found = [...panel(page).querySelectorAll("button")].find((button) =>
    (button.getAttribute("aria-label") ?? button.textContent ?? "").includes(name),
  );
  if (found === undefined) throw new Error(`No button "${name}"`);
  return found;
}

verifies("messenger.activity-steps", () => {
  describe("commands and thinking in the activity panel", () => {
    it("shows a working run's newest 3 steps, then opens and closes the whole list", async () => {
      const { page, runSteps, source } = await liamsChat(working, answer(fiveSteps));
      expect(runSteps).toHaveBeenCalledWith({ source, run: "acme:run:3f9c2a77" });
      const section = [...panel(page).querySelectorAll("section")].find((each) =>
        each.textContent?.startsWith("Commands and thinking"),
      );
      const preview = [...(section?.querySelectorAll("li") ?? [])];
      expect(preview).toHaveLength(3);
      expect(preview[0]?.textContent).toContain("Failed");
      expect(preview[1]?.querySelector("code")?.textContent).toBe(
        "curl -H 'X-Acme-Key: ••• Hidden ' acme.test",
      );
      expect(preview[1]?.querySelector("[title='Hidden']")?.textContent).toBe("••• Hidden ");
      expect(preview[2]?.textContent).toContain("Running");

      const all = buttonNamed(page, "All 5 steps");
      await press(all);
      const list = panel(page).querySelector("ol[aria-label='Commands and thinking, run 3f9c2a']");
      expect([...(list?.querySelectorAll("li") ?? [])].map((each) => each.textContent)).toEqual([
        "14:02Read 4 files",
        "14:03Ran a command",
        "14:04Failedpnpm build",
        "14:05curl -H 'X-Acme-Key: ••• Hidden ' acme.test",
        "14:06pnpm testRunning",
      ]);
      expect(panel(page).textContent).toContain("ACME-9 · run 3f9c2a");
      expect(panel(page).textContent).toContain("No thinking shared in this run.");
      const header = panel(page).querySelector("h2")?.parentElement;
      expect(header?.querySelector("h2")?.textContent).toBe("Commands and thinking");
      expect(document.activeElement?.getAttribute("aria-label")).toBe("Back to the activity");
      expect(header?.contains(document.activeElement)).toBe(true);

      await press(buttonNamed(page, "Back to the activity"));
      await settle();
      expect(document.activeElement?.textContent).toContain("All 5 steps");
    });

    it("links the last run's steps from its card, with its outcome in the list's top line", async () => {
      const { page } = await liamsChat(
        ended,
        answer([command(3, "pnpm lint"), command(5, "git push")]),
      );
      await press(buttonNamed(page, "Commands and thinking · 2 steps"));
      expect(panel(page).textContent).toContain("Done · 14:02–14:07 · 5 min");
      expect(panel(page).querySelectorAll("ol li")).toHaveLength(2);
    });

    it("shows thinking as plain text, cut until Show all", async () => {
      const thinking: TeamRunStep = {
        kind: "thinking",
        at: at(4),
        text: [{ text: "Check <b>the</b> [release](https://acme.test)" }],
      };
      // jsdom lays nothing out: make the clamped thought taller than its box.
      vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(60);
      const { page } = await liamsChat(working, answer([thinking]));
      const paragraph = panel(page).querySelector("p.line-clamp-2");
      expect(paragraph?.textContent).toBe("Check <b>the</b> [release](https://acme.test)");
      expect(paragraph?.querySelector("b, a")).toBeNull();
      const showAll = buttonNamed(page, "Show all");
      expect(showAll.getAttribute("aria-expanded")).toBe("false");
      await press(showAll);
      expect(showAll.getAttribute("aria-expanded")).toBe("true");
      expect(panel(page).querySelector("p.line-clamp-2")).toBeNull();
    });

    it("says when a run has no steps yet, and when its agent's log can't be read", async () => {
      const empty = await liamsChat(working, answer([]));
      expect(panel(empty.page).textContent).toContain("No steps yet.");
      unmountAll();
      const other = await liamsChat(working, answer([command(3, "ls")], false));
      expect(panel(other.page).textContent).toContain("This agent's commands can't be shown here.");
      expect(panel(other.page).querySelector("code")).toBeNull();
    });

    it("says it couldn't read the commands, and tries again", async () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      let fails = true;
      const { page } = await liamsChat(working, async (query) => {
        if (fails) throw new Error("acme host down");
        return answer([command(3, "pnpm test")])(query);
      });
      expect(panel(page).textContent).toContain("Couldn't read the commands.");
      fails = false;
      await press(buttonNamed(page, "Try again"));
      await settle();
      expect(panel(page).querySelector("code")?.textContent).toBe("pnpm test");
    });

    it("reads a running run's steps every 3 seconds, skips a tick while a read is going, and stops when closed", async () => {
      vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
      let release: (() => void) | undefined;
      const { page, runSteps } = await liamsChat(working, (query) =>
        release === undefined
          ? answer([command(3, "pnpm test")])(query)
          : new Promise((resolve) => {
              release = () => void resolve(answer([command(3, "pnpm test")])(query));
            }),
      );
      const first = runSteps.mock.calls.length;
      await act(async () => vi.advanceTimersByTime(3_000));
      await settle();
      expect(runSteps.mock.calls.length).toBe(first + 1);
      // The next read hangs: the ticks while it goes start no other.
      release = () => undefined;
      await act(async () => vi.advanceTimersByTime(3_000));
      await act(async () => vi.advanceTimersByTime(9_000));
      await settle();
      expect(runSteps.mock.calls.length).toBe(first + 2);
      release();
      await settle();
      await press(page.querySelector("header button[aria-controls='messenger-activity']"));
      expect(page.querySelector('aside[id="messenger-activity"]')).toBeNull();
      const closed = runSteps.mock.calls.length;
      await act(async () => vi.advanceTimersByTime(30_000));
      await settle();
      expect(runSteps.mock.calls.length).toBe(closed);
      vi.useRealTimers();
    });

    it("keeps the steps under the stale line when a later read fails", async () => {
      vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      let fails = false;
      const { page } = await liamsChat(working, async (query) => {
        if (fails) throw new Error("acme host down");
        return answer([command(3, "pnpm test")])(query);
      });
      fails = true;
      await act(async () => vi.advanceTimersByTime(3_000));
      await settle();
      expect(panel(page).textContent).toContain(
        "The engine isn't answering. Showing what it said last.",
      );
      expect(panel(page).querySelector("code")?.textContent).toBe("pnpm test");
      vi.useRealTimers();
    });

    it("never opens the list again by itself when the agent's next run starts", async () => {
      vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
      const { page, activity, run, source } = await liamsChat(working, answer(fiveSteps));
      await press(buttonNamed(page, "All 5 steps"));
      expect(panel(page).querySelector("ol[aria-label]")).not.toBeNull();
      const next = (fields: Partial<TeamRun>) =>
        vi.mocked(activity.runs).mockResolvedValue([
          {
            source,
            asOf: now().toISOString(),
            runs: [{ ...run, id: "acme:run:9b1d44", ...fields }],
            complete: true,
          },
        ]);
      next({ state: "queued", lastActivityAt: at(8) });
      await act(async () => vi.advanceTimersByTime(15_000));
      await settle();
      expect(panel(page).querySelector("ol[aria-label]")).toBeNull();
      const box = page.querySelector<HTMLElement>("textarea");
      box?.focus();
      next({ state: "running", startedAt: at(8), lastActivityAt: at(9) });
      await act(async () => vi.advanceTimersByTime(15_000));
      await settle();
      expect(panel(page).querySelector("ol[aria-label]")).toBeNull();
      expect(document.activeElement).toBe(box);
    });

    it("keys rows by their place, so steps that share a time all show", async () => {
      const warned = vi.spyOn(console, "error");
      const { page } = await liamsChat(
        ended,
        answer([command(3, "pnpm lint"), command(3, "pnpm test"), command(3, "pnpm build")]),
      );
      await press(buttonNamed(page, "Commands and thinking · 3 steps"));
      expect([...panel(page).querySelectorAll("ol code")].map((each) => each.textContent)).toEqual([
        "pnpm lint",
        "pnpm test",
        "pnpm build",
      ]);
      const keyWarnings = warned.mock.calls.filter((call) => String(call[0]).includes("same key"));
      expect(keyWarnings).toEqual([]);
    });

    it("keeps a command with a long unbroken part inside the list's column (HAL-22080)", async () => {
      const longCommand = `curl https://api.acme.example/v2/orders/export?since=2026-11-23&fields=${"x".repeat(40)}`;
      const { page } = await liamsChat(working, answer([command(3, longCommand)]));
      await press(buttonNamed(page, "All 1 step"));
      const box = panel(page).querySelector("ol code");
      // jsdom lays nothing out: the box hugs its text, so only max-w-full stops a long token
      // from widening it past the column.
      expect(box?.classList.contains("self-start")).toBe(true);
      expect(box?.classList.contains("max-w-full")).toBe(true);
    });

    it("says No steps yet for a run no source knows", async () => {
      const { page } = await liamsChat(working, async () => undefined);
      expect(panel(page).textContent).toContain("No steps yet.");
    });

    it("wraps a reason with a long unbroken URL inside the panel's column", async () => {
      const url = `https://acme.test/${"a".repeat(200)}`;
      const step = command(3, "acme-deploy", { reason: [{ text: url }] });
      const { page } = await liamsChat(working, answer([step]));
      const reason = [...panel(page).querySelectorAll("p")].find(
        (each) => each.textContent === url,
      );
      expect(reason?.className).toContain("break-words");
    });

    it("keeps what it showed in memory only, never in the page's storage", async () => {
      const { page } = await liamsChat(working, answer([command(3, "acme-deploy --stage blue")]));
      expect(panel(page).querySelector("code")?.textContent).toBe("acme-deploy --stage blue");
      const stored = Object.keys(localStorage).map((key) => localStorage.getItem(key) ?? "");
      expect(stored.join("\n")).not.toContain("acme-deploy");
    });

    it("never calls what it shows safe, secure, redacted or filtered", () => {
      const shown = JSON.stringify(activityWords.steps, (_key, value: unknown) =>
        typeof value === "function" ? String(value) : value,
      );
      expect(shown).not.toMatch(/safe|secure|redact|filter|secrets removed/i);
    });
  });
});

verifies("messenger.activity-steps-details", () => {
  describe("the details of commands and thinking", () => {
    it("links the list from the first step", async () => {
      const { page } = await liamsChat(working, answer([command(3, "pnpm test")]));
      await press(buttonNamed(page, "All 1 step"));
      expect(panel(page).querySelector("ol[aria-label]")).not.toBeNull();
    });

    it("says it couldn't read an ended run's commands under Last run, and tries again", async () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      let fails = true;
      const { page } = await liamsChat(ended, async (query) => {
        if (fails) throw new Error("acme host down");
        return answer([command(3, "pnpm lint")])(query);
      });
      expect(panel(page).textContent).toContain("Couldn't read the commands.");
      fails = false;
      await press(buttonNamed(page, "Try again"));
      await settle();
      expect(buttonNamed(page, "Commands and thinking · 1 step")).toBeDefined();
    });

    it("reads a hidden value to a screen reader as Hidden, and a command as one block", async () => {
      const { page } = await liamsChat(working, answer(fiveSteps));
      const code = [...panel(page).querySelectorAll("code")].find((each) =>
        each.textContent?.startsWith("curl"),
      );
      expect(code?.children).toHaveLength(1);
      expect(code?.firstElementChild?.tagName).toBe("BDI");
      const hidden = code?.querySelector("[title='Hidden']");
      expect(hidden?.querySelector("[aria-hidden='true']")?.textContent).toBe("•••");
      expect(hidden?.querySelector(".sr-only")?.textContent).toBe(" Hidden ");
    });

    it("counts repeated Paperclip tasks", () => {
      expect(activityWords.steps.tool["read-task"](3)).toBe("Read 3 Paperclip tasks");
      expect(activityWords.steps.tool["read-task"](1)).toBe("Read a Paperclip task");
      expect(activityWords.steps.tool["updated-task"](2)).toBe("Updated 2 Paperclip tasks");
    });
  });
});

verifies("messenger.activity-steps-list-header", () => {
  describe("the list of steps in the panel's header, and Show all", () => {
    it("offers Show all only on a thought the clamp cuts", async () => {
      const thinking: TeamRunStep = { kind: "thinking", at: at(4), text: [{ text: "Short" }] };
      const { page } = await liamsChat(working, answer([thinking]));
      expect(panel(page).textContent).toContain("Short");
      expect(panel(page).textContent).not.toContain("Show all");
    });

    it("leads the header with ‹ Activity in place of ‹ Channel while a list shows", async () => {
      const { page } = await liamsChat(working, answer(fiveSteps));
      const header = () => panel(page).querySelector("h2")?.parentElement;
      expect(header()?.querySelector("[data-back-to-activity]")).toBeNull();
      await press(buttonNamed(page, "All 5 steps"));
      expect(header()?.querySelectorAll("[data-back-to-activity]")).toHaveLength(1);
      expect(header()?.querySelector("[data-back-to-channel]")).toBeNull();
      expect(panel(page).querySelectorAll("[data-back-to-activity]")).toHaveLength(1);
      await press(buttonNamed(page, "Back to the activity"));
      await settle();
      expect(header()?.querySelector("h2")?.textContent).toBe("Liam's activity");
    });

    it("leaves the focus in the composer when the list closes because the next run started", async () => {
      vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
      const { page, activity, run, source } = await liamsChat(working, answer(fiveSteps));
      await press(buttonNamed(page, "All 5 steps"));
      const box = page.querySelector<HTMLElement>("textarea");
      box?.focus();
      vi.mocked(activity.runs).mockResolvedValue([
        {
          source,
          asOf: now().toISOString(),
          runs: [{ ...run, id: "acme:run:9b1d44", startedAt: at(8), lastActivityAt: at(9) }],
          complete: true,
        },
      ]);
      await act(async () => vi.advanceTimersByTime(15_000));
      await settle();
      expect(panel(page).querySelector("ol[aria-label]")).toBeNull();
      expect(document.activeElement).toBe(box);
    });

    it("opens again on the activity, not the list, after the panel closed", async () => {
      const { page } = await liamsChat(working, answer(fiveSteps));
      await press(buttonNamed(page, "All 5 steps"));
      const toggle = () => page.querySelector("header button[aria-controls='messenger-activity']");
      await press(toggle());
      await press(toggle());
      expect(panel(page).querySelector("ol[aria-label]")).toBeNull();
      expect(panel(page).querySelector("h2")?.textContent).toBe("Liam's activity");
    });
  });
});
