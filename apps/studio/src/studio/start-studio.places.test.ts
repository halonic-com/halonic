// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type StartedStudio, startStudio } from "./start-studio.ts";

/** Welcome's **Open folder**, which no longer comes first once the app gives Welcome the demo. */
function openFolderButton(root: HTMLElement): HTMLButtonElement | undefined {
  return [...root.querySelectorAll("button")].find((each) =>
    each.textContent?.startsWith("Open folder"),
  );
}

/** A desktop window: jsdom has no `matchMedia`, and the shell follows the phone width with it. */
function desktopMediaQueries(query: string): MediaQueryList {
  return mediaQueries(query, false);
}

/** A phone-wide window: the shell's phone-width query matches. */
function phoneMediaQueries(query: string): MediaQueryList {
  return mediaQueries(query, query.includes("600px"));
}

function mediaQueries(query: string, matches: boolean): MediaQueryList {
  return {
    matches,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  };
}

/**
 * The desktop app's webview: Tauri's IPC answering `pick_folder` with a folder, and the folder's
 * `files` (none unless given).
 */
function desktopWebview(files: Readonly<Record<string, string>> = {}) {
  const invoke = async (command: string, args?: Record<string, unknown>) => {
    if (command === "pick_folder") return "/work/acme";
    if (command === "resource_report") {
      return { engineMemoryBytes: 0, childProcesses: [], dataBytes: 0, freeDiskBytes: 0 };
    }
    if (command === "fs_write") return { status: "written" };
    if (command === "fs_list") return Object.keys(files);
    if (command === "fs_read") return files[String(args?.["path"])] ?? null;
    if (command === "run_logs") return [];
    if (command === "host_settings_read") return {};
    return null;
  };
  return {
    __TAURI_INTERNALS__: { invoke, transformCallback: () => 1, unregisterCallback: () => {} },
  };
}

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

/** jsdom has `<dialog>` but no `showModal()` or `close()`; some pages open one as they draw. */
function fakeModalDialogs(): () => void {
  const prototype = HTMLDialogElement.prototype;
  const original = {
    showModal: Object.getOwnPropertyDescriptor(prototype, "showModal"),
    close: Object.getOwnPropertyDescriptor(prototype, "close"),
  };
  const fakes = {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  };
  for (const [name, value] of Object.entries(fakes)) {
    Object.defineProperty(prototype, name, { configurable: true, value });
  }
  return () => {
    for (const [name, descriptor] of Object.entries(original)) {
      if (descriptor === undefined) Reflect.deleteProperty(prototype, name);
      else Object.defineProperty(prototype, name, descriptor);
    }
  };
}

const placeLinks = (root: HTMLElement) => [
  ...root.querySelectorAll<HTMLAnchorElement>('nav[aria-label="Places"] a'),
];

/** The rail's entries, Settings left out: it sits apart, outside the list. */
const railEntries = (root: HTMLElement) => [
  ...root.querySelectorAll<HTMLButtonElement>('nav[aria-label="Apps"] li button'),
];

const stopped = (root: HTMLElement) =>
  root.textContent?.includes("This page stopped working") === true;

/** The shell's Loading state while a page's code imports (`shell.view-loading-state`). */
const loading = (root: HTMLElement) => root.querySelector('main [aria-busy="true"]') !== null;

/**
 * How long a page's code may take to import. On a loaded CI runner one took over 4 s (HAL-17612);
 * locally each takes well under half a second.
 */
const IMPORT_LIMIT_MS = 15_000;

let element: HTMLDivElement;
let started: StartedStudio | undefined;
let restoreDialogs: () => void;

beforeEach(() => {
  restoreDialogs = fakeModalDialogs();
  window.matchMedia = desktopMediaQueries;
  element = document.createElement("div");
  document.body.append(element);
});

afterEach(async () => {
  await started?.stop();
  started = undefined;
  element.remove();
  restoreDialogs();
});

/** Opens the column's place named `label` and checks its page draws without stopping. */
async function openPlace(label: string) {
  placeLinks(element)
    .find((candidate) => candidate.textContent === label)
    ?.click();
  await vi.waitFor(
    // The sidebar's row: the icon rail marks its own selected entry too, a button with no text.
    () => expect(element.querySelector('a[aria-current="page"]')?.textContent).toBe(label),
    { timeout: 4_000 },
  );
  await pageDraws(label);
}

/** Checks the open page, named `label` in a failure, draws without stopping. */
async function pageDraws(label: string) {
  // Pages load on demand: wait out the import, then until the page drew its heading or
  // stopped, and tell which. Only the import gets the wider limit.
  await vi.waitFor(() => expect(loading(element), `${label} still loading`).toBe(false), {
    timeout: IMPORT_LIMIT_MS,
  });
  await vi.waitFor(
    () => expect(stopped(element) || element.querySelector("main h1") !== null).toBe(true),
    { timeout: 4_000 },
  );
  expect(stopped(element), `the ${label} place stopped working`).toBe(false);
}

verifies("studio.entry", () => {
  // The shell only lets a feature look up the services it lists, so a page that looks up one
  // more stops working in the real app while its package tests pass (HAL-11189).
  it("opens every place in the sidebar of a desktop folder without a page stopping", async () => {
    started = startStudio({
      element,
      // A workspace project, whose rail shows every entry; a folder without `workspace.yaml` is a
      // code folder (HAL-22571).
      window: desktopWebview({ "workspace.yaml": "id: acme\nname: Acme\n" }),
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      storage: memoryStorage(),
    });
    await vi.waitFor(() => expect(element.querySelector("button")).not.toBeNull());
    openFolderButton(element)?.click();
    await vi.waitFor(() => expect(placeLinks(element).length).toBeGreaterThan(0), {
      timeout: 4_000,
    });

    // The list column shows the places of the rail's selected entry, so each entry in turn.
    const visited = new Set<string>();
    const entryCount = railEntries(element).length;
    for (let index = 0; index < entryCount; index++) {
      const entry = railEntries(element)[index];
      entry?.click();
      await vi.waitFor(() => expect(entry?.getAttribute("aria-current")).toBe("page"), {
        timeout: 4_000,
      });
      // A place with a list of its own, as the Inbox or the Library, shows it in place of the
      // places (`shell.rail-frame`): the rail's entry opened its page, which must draw too. It is
      // checked first, while the tab still shows it: the rows below the list open other pages.
      const own = element.querySelector("[data-place-list]")?.getAttribute("data-place-list");
      if (typeof own === "string" && !visited.has(own)) {
        visited.add(own);
        await pageDraws(own);
      }
      const labels = placeLinks(element).map((link) => link.textContent ?? "");
      for (const label of labels.filter((unseen) => !visited.has(unseen))) {
        visited.add(label);
        await openPlace(label);
      }
    }
    expect([...visited]).toEqual(expect.arrayContaining(["Home", "inbox", "library", "Agents"]));
    // Room for every place to use its import limit.
  }, 120_000);
});

/** The innermost element in the page whose text starts with `text`; a click on it reaches its row. */
const pageText = (root: HTMLElement, text: string) =>
  [...root.querySelectorAll<HTMLElement>("main *")]
    .filter((each) => each.textContent?.startsWith(text) === true)
    .at(-1);

verifies("shell.studio-phone", () => {
  // Sofia saw a skill's folder name in the phone top bar (HAL-12278); HAL-11790 named the page.
  it("names a Library item's page by the item's name in the phone top bar, not its folder", async () => {
    window.matchMedia = phoneMediaQueries;
    started = startStudio({
      element,
      window: desktopWebview({
        "workspace.yaml": "id: acme\nname: Acme\n",
        "library/skills/friendly-tone/SKILL.md":
          "---\nname: Friendly tone\ndescription: Warm replies.\n---\nBe kind.\n",
      }),
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      storage: memoryStorage(),
    });
    await vi.waitFor(() => expect(element.querySelector("button")).not.toBeNull());
    openFolderButton(element)?.click();
    for (const step of ["More", "Library", "Skills", "Friendly tone"]) {
      const target = () =>
        step === "More"
          ? [...element.querySelectorAll("a")].find((each) => each.textContent === step)
          : pageText(element, step);
      await vi.waitFor(() => expect(target()).toBeDefined(), { timeout: 4_000 });
      target()?.click();
    }

    await vi.waitFor(
      () => expect(element.querySelector("header p")?.textContent).toBe("Friendly tone"),
      { timeout: 4_000 },
    );
    expect(document.title).toMatch(/^Friendly tone · /);
  }, 30_000);
});
