// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { addressSentItems, normalAddressOf } from "./served-shortcut.ts";
import { type StartedStudio, startStudio } from "./start-studio.ts";

/** A phone's window, 390px wide with a touchscreen. Each `(width < Npx)` query matches below N. */
function phoneMediaQueries(query: string): MediaQueryList {
  const below = Number(/\(width < (\d+)px\)/.exec(query)?.[1] ?? Number.NaN);
  return {
    matches: query === "(pointer: coarse)" || 390 < below,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  };
}

/** The phone's bottom bar. */
const bottomBar = 'nav[aria-label="Places"]';

let element: HTMLElement;
let started: StartedStudio | undefined;

beforeEach(() => {
  window.matchMedia = phoneMediaQueries;
  element = document.createElement("div");
  document.body.append(element);
});

afterEach(async () => {
  await started?.stop();
  started = undefined;
  element.remove();
  window.history.replaceState(null, "", "/");
});

/** Starts the served Studio on Acme at `address`, on a phone. */
function startAt(address: string): StartedStudio {
  window.history.replaceState(null, "", address);
  return startStudio({
    element,
    window,
    userAgent: "Mozilla/5.0 (Linux; Android 15)",
    fetch: async (path) =>
      path === "/api/workspace"
        ? Response.json({ name: "Acme", sample: false, folder: "~/Projects/acme" })
        : Response.json({ runs: [] }),
  });
}

/** A run of Acme's that waits for your OK, so Home's Needs you lists it. */
const waiting = {
  id: "run_acme1",
  status: "waiting",
  workflowId: "reply",
  hubId: "support",
  startedAt: "2026-11-19T10:00:00.000Z",
  lastSeq: 4,
  accepts: ["approve", "reject"],
  approvals: [
    {
      agent: "writer",
      tool: "read_note",
      connector: "notes",
      args: {},
      callId: "call_1",
      at: "2026-11-19T10:00:01.000Z",
      state: "draft",
      branch: null,
      item: null,
    },
  ],
};

/**
 * A phone's page at `/studio/?app=home` whose tab records the addresses it goes to: jsdom's own
 * window can't navigate, and its location can't be replaced.
 */
function homeAlonePage(opened: string[]): object {
  return Object.assign(new EventTarget(), {
    document,
    localStorage: window.localStorage,
    matchMedia: phoneMediaQueries,
    location: {
      pathname: "/studio/",
      search: "?app=home",
      assign: (address: string) => opened.push(address),
    },
  });
}

/** The element `selector` finds, once the page draws it. */
function shown(selector: string): Promise<Element> {
  return vi.waitFor(
    () => {
      const found = element.querySelector(selector);
      expect(found).not.toBeNull();
      return found as Element;
    },
    { timeout: 4_000 },
  );
}

/**
 * Checks the lone view runs edge to edge on the page's ground, with no frame, under its visible
 * heading `name`, as the served page draws it on a phone (HAL-22751).
 */
async function expectEdgeToEdgeUnder(name: string): Promise<void> {
  const frame = await shown("[data-focused-app]");
  expect(frame.classList).toContain("bg-surface");
  expect(frame.classList).not.toContain("p-2");
  const heading = await vi.waitFor(
    () => {
      const found = [...element.querySelectorAll("h1")].find((each) => each.textContent === name);
      expect(found).toBeDefined();
      return found as HTMLHeadingElement;
    },
    { timeout: 4_000 },
  );
  expect(heading.closest(".sr-only")).toBeNull();
}

verifies("shell.phone-shortcut", () => {
  it("shows the Inbox alone, without the bottom bar, at /?app=inbox", async () => {
    started = startAt("/?app=inbox");

    await shown('[data-focused-app="inbox"]');
    await vi.waitFor(() => expect(document.title).toBe("Inbox · Acme · Halonic Inbox"), {
      timeout: 4_000,
    });
    expect(element.querySelector(bottomBar)).toBeNull();
  });

  it("shows Home's page alone at /?app=home", async () => {
    started = startAt("/?app=home");

    await shown('[data-rail-entry-window="home"]');
    expect(element.querySelector(bottomBar)).toBeNull();
  });

  it("runs the Inbox alone edge to edge on a phone, under its heading", async () => {
    started = startAt("/?app=inbox");

    await expectEdgeToEdgeUnder("Inbox");
    expect(element.querySelector("[data-sidebar-frame]")?.classList).not.toContain("gap-2");
  });

  it("runs Home alone edge to edge on a phone, under its heading", async () => {
    started = startAt("/?app=home");

    await expectEdgeToEdgeUnder("Home");
    expect(element.querySelector("[data-rail-entry-window] main")?.classList).not.toContain(
      "border",
    );
  });

  it("keeps today's layout at the normal address", async () => {
    started = startAt("/");

    await shown(bottomBar);
    expect(element.querySelector("[data-focused-app]")).toBeNull();
  });

  it("keeps today's layout for Settings and for a sub-app the served Studio doesn't have", async () => {
    for (const address of ["/?app=settings", "/?app=messenger", "/?app=nothing"]) {
      started = startAt(address);
      await shown(bottomBar);
      expect(element.querySelector("[data-focused-app]")).toBeNull();
      await started.stop();
      started = undefined;
    }
  });

  it("opens Studio at its normal address in the same tab, with the page of another sub-app open", async () => {
    const opened: string[] = [];
    started = startStudio({
      element,
      window: homeAlonePage(opened),
      userAgent: "Mozilla/5.0 (Linux; Android 15)",
      fetch: async (path) =>
        path === "/api/workspace"
          ? Response.json({ name: "Acme", sample: false, folder: "~/Projects/acme" })
          : Response.json({ runs: [waiting], agents: { writer: "Writer" } }),
    });

    const item = await vi.waitFor(
      () => {
        const found = [...element.querySelectorAll<HTMLElement>("[role=gridcell]")].find((each) =>
          /Writer wants to use read_note/.test(each.textContent ?? ""),
        );
        expect(found).toBeDefined();
        return found as HTMLElement;
      },
      { timeout: 4_000 },
    );
    item.click();

    expect(opened).toEqual(["/studio/?open=inbox"]);
  });

  it("opens Studio at the page's own address, without the shortcut's query", () => {
    const page = { location: { pathname: "/studio/", search: "?app=inbox" } };

    expect(normalAddressOf(page)).toBe("/studio/");
    expect(normalAddressOf({})).toBe("/");
    expect(normalAddressOf(page, "run/run_acme1")).toBe("/studio/?open=run%2Frun_acme1");
  });

  it("opens the page the normal address names, in today's layout", async () => {
    started = startAt("/?open=inbox");

    // The page opens a moment after the window draws, so wait for it rather than read the first
    // draw.
    await vi.waitFor(
      () =>
        expect(element.querySelector(`${bottomBar} [aria-current="page"]`)?.textContent).toContain(
          "Inbox",
        ),
      { timeout: 4_000 },
    );
    expect(element.querySelector("[data-focused-app]")).toBeNull();
  });

  it("sends the address's page once, to the window that still listens a moment later", async () => {
    const page = { location: { pathname: "/studio/", search: "?open=inbox" } };
    const sentItems = addressSentItems(page);
    const heard: string[][] = [[], [], []];
    const listenerOf = (index: number) => (key: string) => heard[index]?.push(key);

    const stopFirst = sentItems?.subscribe(listenerOf(0));
    stopFirst?.();
    sentItems?.subscribe(listenerOf(1));
    await settle();
    sentItems?.subscribe(listenerOf(2));
    await settle();

    expect(heard).toEqual([[], ["inbox"], []]);
  });

  it("sends nothing when the only window stopped listening before the moment passed", async () => {
    const page = { location: { pathname: "/studio/", search: "?open=inbox" } };
    const heard: string[] = [];

    const stop = addressSentItems(page)?.subscribe((key) => heard.push(key));
    stop?.();
    await settle();

    expect(heard).toEqual([]);
  });

  it("names no page for an address without one, or with an empty one", () => {
    expect(
      addressSentItems({ location: { pathname: "/studio/", search: "?open=" } }),
    ).toBeUndefined();
    expect(
      addressSentItems({ location: { pathname: "/studio/", search: "?app=inbox" } }),
    ).toBeUndefined();
    expect(addressSentItems({})).toBeUndefined();
  });
});

/** Lets queued microtasks run, as the address's page is sent on one. */
function settle(): Promise<void> {
  return new Promise((resolve) => queueMicrotask(resolve));
}
