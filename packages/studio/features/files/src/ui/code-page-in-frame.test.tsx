// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { codeFrameRenameAsks, takeRenameAsked } from "../rename-request.ts";
import { forgetOpenedEditors } from "../test-support/code-editor.ts";
import { codePane, showCodePage } from "../test-support/code-page.tsx";
import { unmountAll } from "../test-support/render.tsx";
import { rowNamed, settled } from "../test-support/sidebar.ts";

// The real editor is tested in its own package; here a stand-in lets the pane draw.
vi.mock("@halonicjs/studio-code-editor", () => import("../test-support/code-editor.ts"));

afterEach(() => {
  unmountAll();
  forgetOpenedEditors();
  // The queues outlive a test: nothing one test leaves may reach the next.
  takeRenameAsked();
  codeFrameRenameAsks.take();
});

/** The window's list column, which `showCodePage` draws as an `aside` with `listInFrame`. */
function frameOf(page: HTMLElement): HTMLElement {
  const frame = page.querySelector<HTMLElement>("aside");
  if (frame === null) throw new Error("no list column in the window");
  return frame;
}

verifies("files.code-page", () => {
  it("leaves its own tree out while the window draws it in the list column", async () => {
    const { page } = await showCodePage({ listInFrame: true });

    expect(codePane(page, "list")).toBeNull();
    expect(page.querySelectorAll('[role="tree"]')).toHaveLength(1);
    expect(frameOf(page).querySelector('[role="tree"]')).not.toBeNull();
    expect(frameOf(page).querySelector("h1")?.textContent).toBe("Code");
    expect(page.querySelector("h1.sr-only")?.textContent).toBe("Code");
    expect(codePane(page, "content")?.getAttribute("aria-label")).toBe("No file open");
  });

  it("shows in the pane the file picked in the window's list column, and marks its row", async () => {
    const { page, opened } = await showCodePage({ listInFrame: true });

    act(() => rowNamed(frameOf(page), "README.md").click());
    await settled();

    expect(codePane(page, "content")?.querySelector("h2")?.textContent).toBe("README.md");
    expect(rowNamed(frameOf(page), "README.md").getAttribute("aria-selected")).toBe("true");
    expect(opened).toEqual([]);
  });

  it("draws its own tree beside the pane while the window's list column shows the Files view", async () => {
    // The window gives the page no `listInFrame` while Files is picked on the sidebar's switch.
    const { page, sidebar } = await showCodePage({ withSidebar: true });

    expect(sidebar?.querySelectorAll('[role="tree"]')).toHaveLength(1);
    expect(page.querySelector("aside")).toBeNull();
    expect(page.querySelectorAll('[role="tree"]')).toHaveLength(1);
    expect(codePane(page, "list")?.querySelector('[role="tree"]')).not.toBeNull();
    expect(codePane(page, "list")?.querySelector("h1")?.textContent).toBe("Code");

    const list = codePane(page, "list") as HTMLElement;
    act(() => rowNamed(list, "README.md").click());
    await settled();

    expect(codePane(page, "content")?.querySelector("h2")?.textContent).toBe("README.md");
    expect(rowNamed(list, "README.md").getAttribute("aria-selected")).toBe("true");
  });

  it("edits the pane's file name in the window's list column on F2", async () => {
    const { page } = await showCodePage({ listInFrame: true });
    act(() => rowNamed(frameOf(page), "README.md").click());
    await settled();

    const file = codePane(page, "content")?.querySelector("section");
    await act(async () => {
      file?.dispatchEvent(new KeyboardEvent("keydown", { key: "F2", bubbles: true }));
    });
    await settled();

    expect(rowNamed(frameOf(page), "README.md").querySelector("input")).not.toBeNull();
    expect(takeRenameAsked()).toBeUndefined();
  });
});
