// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { FileReviewHost } from "../file-review.ts";
import { forgetOpenedEditors } from "../test-support/code-editor.ts";
import { codePane, openFolders, showCodePage } from "../test-support/code-page.tsx";
import { unmountAll } from "../test-support/render.tsx";
import { settled } from "../test-support/sidebar.ts";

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
    await openFolders(page, "src", "src/checkout");
    expect(shownPaths(page)).toEqual(["src", "src/checkout", "src/checkout/refunds.ts"]);
  });

  it("follows the files to review as they change", async () => {
    const { host, change } = reviewOf(["README.md"]);
    const { page } = await showCodePage({ review: host });
    await pick(page, "Changed");
    await change(["README.md", "src/checkout/orders.ts"]);
    await openFolders(page, "src", "src/checkout");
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
      "Can't read the changes to review. Halonic ran into a problem it can't explain yet.",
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
});
