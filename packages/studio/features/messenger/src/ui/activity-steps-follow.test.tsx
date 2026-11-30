// @vitest-environment jsdom
import type { TeamRun, TeamRunStep, TeamRunSteps } from "@halonicjs/ports";
import type { AgentActivity } from "@halonicjs/studio-services";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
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

const command = (index: number): TeamRunStep => ({
  kind: "command",
  at: at(3),
  state: "done",
  command: [{ text: `pnpm test --shard ${index}` }],
});

/** Liam's working chat, whose run has as many steps as `count()` says at each read. */
async function liamsChat(count: () => number) {
  const messaging = new FakeAgentMessaging({ now });
  const source = messaging.addSource({ label: "Paperclip · Acme" });
  const liam = messaging.addAgent(source.id, { name: "Liam" });
  messaging.addConversation(liam.id, { title: "Reviews" });
  const run: TeamRun = {
    id: "acme:run:3f9c2a77",
    source: source.id,
    agent: liam.id,
    task: { id: "acme:task:9", identifier: "ACME-9", title: "Ship the site" },
    state: "running",
    startedAt: at(2),
    lastActivityAt: at(8),
    canStop: false,
  };
  const activity: AgentActivity = {
    runs: vi.fn(async () => [
      { source: source.id, asOf: now().toISOString(), runs: [run], complete: true },
    ]),
    pullRequests: vi.fn(async () => []),
    runSteps: vi.fn(async (query): Promise<TeamRunSteps> => {
      const steps = Array.from({ length: count() }, (_, index) => command(index + 1));
      return { ...query, asOf: now().toISOString(), readable: true, steps, total: steps.length };
    }),
  };
  const page = await openMessenger(messaging, [], false, now, activity);
  await openChat(page, "Liam");
  await settle();
  return page;
}

function panelBody(page: HTMLElement): HTMLElement {
  const body = page.querySelector<HTMLElement>("[data-activity-body]");
  if (body === null) throw new Error("No activity panel");
  return body;
}

function buttonNamed(page: HTMLElement, name: string): HTMLButtonElement | undefined {
  return [...panelBody(page).querySelectorAll("button")].find((button) =>
    (button.textContent ?? "").includes(name),
  );
}

/** jsdom lays nothing out: the body holds 1,000 px of steps in a 200 px window. */
function sizeTheBody(): void {
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(1_000);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(200);
}

/** The person scrolls the body to `top`. */
async function scrollTo(body: HTMLElement, top: number): Promise<void> {
  body.scrollTop = top;
  await act(async () => body.dispatchEvent(new Event("scroll")));
}

async function nextRead(): Promise<void> {
  await act(async () => vi.advanceTimersByTime(3_000));
  await settle();
}

verifies("messenger.activity-steps-follow", () => {
  describe("a run's list of steps follows its newest step", () => {
    it("opens at the newest step and jumps to each new one", async () => {
      vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
      sizeTheBody();
      let count = 4;
      const page = await liamsChat(() => count);
      const all = buttonNamed(page, "All 4 steps");
      if (all === undefined) throw new Error("No way into the list");
      await press(all);
      expect(panelBody(page).scrollTop).toBe(1_000);
      panelBody(page).scrollTop = 790;
      count = 5;
      await nextRead();
      expect(panelBody(page).querySelectorAll("ol li")).toHaveLength(5);
      expect(panelBody(page).scrollTop).toBe(1_000);
      expect(buttonNamed(page, "Jump to newest")).toBeUndefined();
    });

    it("shows Jump to newest as soon as the person scrolls up, and hides it back at the end", async () => {
      sizeTheBody();
      const page = await liamsChat(() => 4);
      const all = buttonNamed(page, "All 4 steps");
      if (all === undefined) throw new Error("No way into the list");
      await press(all);
      const body = panelBody(page);
      await scrollTo(body, 100);
      expect(buttonNamed(page, "Jump to newest")?.textContent).toBe("Jump to newest ↓");
      await scrollTo(body, 790);
      expect(buttonNamed(page, "Jump to newest")).toBeUndefined();
    });

    it("never takes its own jump to the end for the person scrolling", async () => {
      sizeTheBody();
      const page = await liamsChat(() => 4);
      const all = buttonNamed(page, "All 4 steps");
      if (all === undefined) throw new Error("No way into the list");
      await press(all);
      const body = panelBody(page);
      // The list grew after the jump, so the jump's own scroll event now lands short of the end.
      vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(1_400);
      await act(async () => body.dispatchEvent(new Event("scroll")));
      expect(buttonNamed(page, "Jump to newest")).toBeUndefined();
    });

    it("fades a new step in over 120 ms with no rise, and not at all under reduced motion", async () => {
      vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
      sizeTheBody();
      const animate = vi.fn(() => ({ finished: Promise.resolve() }) as unknown as Animation);
      HTMLElement.prototype.animate = animate;
      try {
        let count = 4;
        const page = await liamsChat(() => count);
        const all = buttonNamed(page, "All 4 steps");
        if (all === undefined) throw new Error("No way into the list");
        await press(all);
        animate.mockClear();
        count = 5;
        await nextRead();
        const newRow = panelBody(page).querySelector("ol li:last-child");
        const fades = animate.mock.contexts.map((element, index) => ({
          element,
          call: animate.mock.calls[index] as unknown[],
        }));
        const fade = fades.find((each) => each.element === newRow);
        expect(fade?.call[0]).toEqual([{ opacity: 0 }, { opacity: 1 }]);
        expect(fade?.call[1]).toMatchObject({ duration: 120 });
        animate.mockClear();
        vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce") }));
        count = 6;
        await nextRead();
        expect(panelBody(page).querySelectorAll("ol li")).toHaveLength(6);
        const rowFades = animate.mock.contexts.filter((element) =>
          (element as HTMLElement).matches("ol li"),
        );
        expect(rowFades).toEqual([]);
      } finally {
        Reflect.deleteProperty(HTMLElement.prototype, "animate");
        vi.unstubAllGlobals();
      }
    });

    it("fades the panel's body as the list opens and as it closes", async () => {
      const animate = vi.fn(() => ({ finished: Promise.resolve() }) as unknown as Animation);
      HTMLElement.prototype.animate = animate;
      try {
        const page = await liamsChat(() => 4);
        const body = panelBody(page);
        const bodyFades = () => animate.mock.contexts.filter((element) => element === body).length;
        const before = bodyFades();
        const all = buttonNamed(page, "All 4 steps");
        if (all === undefined) throw new Error("No way into the list");
        await press(all);
        expect(bodyFades()).toBe(before + 1);
        const back = page.querySelector<HTMLButtonElement>("[data-back-to-activity]");
        await press(back);
        expect(bodyFades()).toBe(before + 2);
      } finally {
        Reflect.deleteProperty(HTMLElement.prototype, "animate");
      }
    });

    it("keeps the end while the list grows, and stops once the person scrolled up", async () => {
      const resized: (() => void)[] = [];
      vi.stubGlobal(
        "ResizeObserver",
        class {
          constructor(callback: () => void) {
            resized.push(callback);
          }
          observe(): void {}
          disconnect(): void {}
        },
      );
      try {
        sizeTheBody();
        const page = await liamsChat(() => 4);
        const all = buttonNamed(page, "All 4 steps");
        if (all === undefined) throw new Error("No way into the list");
        const watching = resized.length;
        await press(all);
        const body = panelBody(page);
        expect(body.scrollTop).toBe(1_000);
        const resize = () =>
          act(async () => {
            for (const callback of resized.slice(watching)) callback();
          });
        vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(1_400);
        // The jump's own scroll event lands after the list grew.
        await act(async () => body.dispatchEvent(new Event("scroll")));
        await resize();
        expect(body.scrollTop).toBe(1_400);
        expect(buttonNamed(page, "Jump to newest")).toBeUndefined();
        await scrollTo(body, 100);
        vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(1_800);
        await resize();
        expect(body.scrollTop).toBe(100);
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it("brings the activity back where the person left it after ‹ Activity", async () => {
      sizeTheBody();
      const page = await liamsChat(() => 4);
      const body = panelBody(page);
      body.scrollTop = 0;
      const all = buttonNamed(page, "All 4 steps");
      if (all === undefined) throw new Error("No way into the list");
      await press(all);
      expect(body.scrollTop).toBe(1_000);
      await press(page.querySelector<HTMLButtonElement>("[data-back-to-activity]"));
      expect(panelBody(page).scrollTop).toBe(0);
    });

    it("stops following once scrolled up, and Jump to newest brings the person back", async () => {
      vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
      sizeTheBody();
      let count = 4;
      const page = await liamsChat(() => count);
      const all = buttonNamed(page, "All 4 steps");
      if (all === undefined) throw new Error("No way into the list");
      await press(all);
      const body = panelBody(page);
      await scrollTo(body, 100);
      count = 5;
      await nextRead();
      expect(body.scrollTop).toBe(100);
      const jump = buttonNamed(page, "Jump to newest");
      expect(jump?.textContent).toBe("Jump to newest ↓");
      await press(jump);
      expect(body.scrollTop).toBe(1_000);
      expect(buttonNamed(page, "Jump to newest")).toBeUndefined();
    });
  });
});
