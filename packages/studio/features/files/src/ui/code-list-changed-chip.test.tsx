// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { FileReviewHost } from "../file-review.ts";
import { filesWords } from "../files-words.ts";
import { forgetOpenedEditors } from "../test-support/code-editor.ts";
import { codePane, openFolders, showCodePage } from "../test-support/code-page.tsx";
import { unmountAll } from "../test-support/render.tsx";
import { listing, rowNamed, settled } from "../test-support/sidebar.ts";

// The real editor is tested in its own package; here a stand-in lets the pane draw.
vi.mock("@halonicjs/studio-code-editor", () => import("../test-support/code-editor.ts"));

afterEach(() => {
  unmountAll();
  forgetOpenedEditors();
});

/** The app's changes to review, listing `paths` until `change` gives new ones, or failing. */
function reviewOf(paths: readonly string[] | Error) {
  let current = paths;
  const listeners = new Set<() => void>();
  const stop = vi.fn();
  const host = {
    changesIn: async () => null,
    accept: async () => ({ status: "stale" }) as const,
    reject: async () => ({ status: "stale" }) as const,
    subscribe: () => () => undefined,
    filesToReview: vi.fn(async () => {
      if (current instanceof Error) throw current;
      return current;
    }),
    subscribeAll: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        stop();
        listeners.delete(listener);
      };
    },
  } satisfies FileReviewHost;
  const change = async (next: readonly string[]) => {
    current = next;
    await act(async () => {
      for (const listener of [...listeners]) listener();
    });
    await settled();
  };
  return { host, change, stop, listeners };
}

/** A review host whose reads answer in turn with `answers`, and whose listeners the test calls. */
function queuedReview(answers: Array<Promise<readonly string[]>>) {
  const { host, listeners } = reviewOf([]);
  const queued = {
    ...host,
    filesToReview: vi.fn(() => answers.shift() ?? Promise.resolve([])),
  } satisfies FileReviewHost;
  const wake = async () => {
    await act(async () => {
      for (const listener of [...listeners]) listener();
    });
  };
  return { host: queued, wake };
}

/** A read that answers, or fails, when the test says so. */
function pendingRead() {
  let answer: (paths: readonly string[]) => void = () => undefined;
  let fail: (error: Error) => void = () => undefined;
  const promise = new Promise<readonly string[]>((resolve, reject) => {
    answer = resolve;
    fail = reject;
  });
  return { promise, answer, fail };
}

/** A failure with no reason of its own to show, as an internal one reads. */
const unreadable = new Error("EACCES: review/acme.json");

/** The chip whose label starts with `label`, by its radio. */
function chip(page: HTMLElement, label: string): HTMLInputElement | undefined {
  const found = [...page.querySelectorAll<HTMLLabelElement>('[role="radiogroup"] label')].find(
    (item) => item.textContent?.startsWith(label),
  );
  return found?.querySelector<HTMLInputElement>('input[type="radio"]') ?? undefined;
}

async function pick(page: HTMLElement, label: string): Promise<void> {
  act(() => chip(page, label)?.click());
  await settled();
}

function chipLabels(page: HTMLElement): string[] {
  return [...page.querySelectorAll('[role="radiogroup"] label')].map(
    (item) => item.textContent ?? "",
  );
}

function shownPaths(page: HTMLElement): string[] {
  return [...page.querySelectorAll<HTMLElement>("[data-path]")].map(
    (row) => row.dataset["path"] ?? "",
  );
}

function tryAgain(page: HTMLElement): HTMLButtonElement | undefined {
  return [...page.querySelectorAll("button")].find((button) =>
    button.textContent?.startsWith("Try again"),
  );
}

function note(page: HTMLElement): string | null | undefined {
  return codePane(page, "list")?.querySelector('[role="status"] [data-tree-note]')?.textContent;
}

verifies("files.code-list-changed-chip", () => {
  it("shows Changed between All and Problems, with the number of files to review", async () => {
    const { host } = reviewOf(["README.md", "src/checkout/refunds.ts"]);
    const { page } = await showCodePage({ review: host });
    expect(chipLabels(page)).toEqual(["All", "Changed2, 2 files to review", "Problems"]);
  });

  it("lists only the files to review, under their folders", async () => {
    const { host } = reviewOf(["src/checkout/refunds.ts"]);
    const { page } = await showCodePage({ review: host });
    await pick(page, "Changed");
    expect(shownPaths(page)).toEqual(["src", "src/checkout", "src/checkout/refunds.ts"]);
  });

  it("opens the folders that hold the files to review, and puts them back on All", async () => {
    const { host } = reviewOf(["README.md", "src/checkout/refunds.ts"]);
    const { page } = await showCodePage({ review: host });
    await openFolders(page, "src");
    const before = shownPaths(page);

    await pick(page, "Changed");
    expect(shownPaths(page)).toEqual([
      "src",
      "src/checkout",
      "src/checkout/refunds.ts",
      "README.md",
    ]);

    await pick(page, "All");
    expect(shownPaths(page)).toEqual(before);
  });

  it("keeps a folder closed by hand while Changed is on", async () => {
    const { host } = reviewOf(["README.md", "src/checkout/refunds.ts"]);
    const { page } = await showCodePage({ review: host });
    await pick(page, "Changed");

    // Changed shows `src/checkout` open, so the click closes it.
    await openFolders(page, "src/checkout");
    expect(shownPaths(page)).toEqual(["src", "src/checkout", "README.md"]);
  });

  it("follows the files to review as they change", async () => {
    const { host, change } = reviewOf(["README.md"]);
    const { page } = await showCodePage({ review: host });
    await pick(page, "Changed");
    await change(["README.md", "src/checkout/orders.ts"]);
    expect(chipLabels(page)).toContain("Changed2, 2 files to review");
    expect(shownPaths(page)).toEqual([
      "src",
      "src/checkout",
      "src/checkout/orders.ts",
      "README.md",
    ]);
  });

  it("says so in the status region when no file is to review, and keeps the chip", async () => {
    const { host, change } = reviewOf(["README.md"]);
    const { page } = await showCodePage({ review: host });
    await pick(page, "Changed");
    await change([]);
    expect(chipLabels(page)).toEqual(["All", "Changed0, 0 files to review", "Problems"]);
    expect(note(page)).toBe("No changes to review.");
    expect(shownPaths(page)).toEqual([]);
  });

  it("says why when the files to review can't be read", async () => {
    const { host } = reviewOf(unreadable);
    const { page } = await showCodePage({ review: host });
    await pick(page, "Changed");
    expect(note(page)).toBe(
      "Couldn't read the changes to review. Halonic ran into a problem it can't explain yet.",
    );
  });

  it("shows no Changed chip where the app gives no changes to review", async () => {
    const { page } = await showCodePage();
    expect(chipLabels(page)).toEqual(["All", "Problems"]);
  });

  it("stops listening when the column goes, and reads nothing after", async () => {
    const { host, stop, listeners } = reviewOf(["README.md"]);
    await showCodePage({ review: host });
    const late = [...listeners];
    const reads = host.filesToReview.mock.calls.length;
    unmountAll();
    expect(stop).toHaveBeenCalledTimes(1);
    for (const listener of late) listener();
    await settled();
    expect(host.filesToReview.mock.calls.length).toBe(reads);
  });

  it("keeps the newest read when an older one answers last", async () => {
    const slow = pendingRead();
    const { host, wake } = queuedReview([
      Promise.resolve(["README.md"]),
      slow.promise,
      Promise.resolve([]),
    ]);
    const { page } = await showCodePage({ review: host });
    await wake();
    await wake();
    await settled();
    await act(async () => slow.answer(["README.md", "src/checkout/orders.ts"]));
    await settled();
    expect(chipLabels(page)).toContain("Changed0, 0 files to review");
  });

  it("says nothing and shows no number while the first read is out", async () => {
    const { host } = queuedReview([pendingRead().promise]);
    const { page } = await showCodePage({ review: host });
    await pick(page, "Changed");
    expect(chipLabels(page)).toContain("Changed");
    expect(note(page)).toBeUndefined();
  });

  it("says nothing while the files to review name a file the tree doesn't list yet", async () => {
    const { host } = reviewOf(["src/checkout/new-refunds.ts"]);
    const { page } = await showCodePage({ review: host });
    await pick(page, "Changed");
    expect(chipLabels(page)).toContain("Changed1, 1 file to review");
    expect(note(page)).toBeUndefined();
  });

  it("reads the files again with Try again after a failed read", async () => {
    const { host } = queuedReview([Promise.reject(unreadable), Promise.resolve(["README.md"])]);
    const { page } = await showCodePage({ review: host });
    await pick(page, "Changed");
    expect(tryAgain(page)).toBeDefined();
    await act(async () => tryAgain(page)?.click());
    await settled();
    expect(note(page)).toBeUndefined();
    expect(shownPaths(page)).toEqual(["README.md"]);
  });

  it("shows Checking… while Try again reads, and offers it again after another failure", async () => {
    const second = pendingRead();
    const { host } = queuedReview([
      Promise.reject(unreadable),
      second.promise,
      Promise.resolve(["README.md"]),
    ]);
    const { page } = await showCodePage({ review: host });
    await pick(page, "Changed");
    await act(async () => tryAgain(page)?.click());
    expect(tryAgain(page)?.getAttribute("aria-busy")).toBe("true");
    expect(tryAgain(page)?.textContent).toContain("Checking…");

    await act(async () => second.fail(unreadable));
    await settled();
    expect(tryAgain(page)?.hasAttribute("aria-busy")).toBe(false);
    expect(chipLabels(page)).toContain("Changed");

    await act(async () => tryAgain(page)?.click());
    await settled();
    expect(shownPaths(page)).toEqual(["README.md"]);
  });

  it("moves Go to Files to the checked chip while Changed shows neither a row nor a line", async () => {
    const { host } = reviewOf(["src/checkout/new-refunds.ts"]);
    const { page } = await showCodePage({ review: host, host: { read: async () => null } });
    act(() => rowNamed(page, "README.md").click());
    await settled();
    await pick(page, "Changed");

    const goTo = [...page.querySelectorAll("button")].find(
      (button) => button.textContent === "Go to Files",
    );
    act(() => goTo?.click());

    expect(document.activeElement).toBe(chip(page, "Changed"));
  });

  it("leaves the empty-workspace hint out while Changed shows no row", async () => {
    const { host } = reviewOf(["src/checkout/new-refunds.ts"]);
    const { page } = await showCodePage({
      review: host,
      host: { list: async () => listing(["workspace.yaml"]) },
    });
    await pick(page, "Changed");
    expect(codePane(page, "list")?.textContent).not.toContain(filesWords.emptyTitle);
    expect(shownPaths(page)).toEqual([]);
  });
});
