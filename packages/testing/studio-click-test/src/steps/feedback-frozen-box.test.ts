import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { clickTestSteps } from "../steps.ts";
import { keys } from "../webdriver.ts";
import {
  feedbackFrozenBox,
  feedbackOverlay,
  frozenBox,
  frozenBoxOverMenu,
} from "./feedback-frozen-box.ts";
import { menuOf } from "./files-kit.ts";

const helpMenu = menuOf("help-trigger");
const shortcut = `${keys.control}+${keys.shift}+f`;
const menuRect = { x: 16, y: 500, width: 240, height: 120 };

/** How the fake main window answers Help, the shortcut, a held drag and Esc. */
interface OverlayScript {
  readonly menuOpens?: boolean;
  readonly overlayShows?: boolean;
  readonly menuCloses?: boolean;
  /** Whether the box shows the still while it is drawn. */
  readonly frozen?: boolean;
  /** What the page's script reads: the canvas's size and the still's, or the shell's refusal. */
  readonly sizes?: unknown;
  readonly escapeCloses?: boolean;
}

/** The demo's window with the sidebar's Help menu and the feedback overlay, as `script` says. */
function studioWithOverlay(script: OverlayScript = {}): FakeStudio {
  const { menuOpens = true, overlayShows = true, menuCloses = true, frozen = true } = script;
  const { escapeCloses = true } = script;
  const studio = fakeStudio("Acme");
  studio.rootAttributes.set("id", "help-trigger");
  studio.rootAttributes.set("aria-expanded", "false");
  studio.styles.set(`${helpMenu} display`, "none");
  studio.rects.set(helpMenu, menuRect);
  const setMenu = (open: boolean) => {
    studio.rootAttributes.set("aria-expanded", String(open));
    studio.styles.set(`${helpMenu} display`, open ? "block" : "none");
  };
  button(studio, "main", "Help", () => {
    if (menuOpens) setMenu(true);
  });
  button(studio, "main", shortcut, () => {
    if (!overlayShows) return;
    studio.elements.set(feedbackOverlay, 1);
    if (menuCloses) setMenu(false);
  });
  studio.onDrag = () => {
    if (frozen) studio.elements.set(frozenBox, 1);
  };
  studio.scriptAnswers.push(
    script.sizes ?? {
      canvas: frozen ? { width: 2560, height: 1600 } : null,
      still: { width: 2560, height: 1600 },
    },
  );
  const closeOverlay = () => {
    studio.elements.set(feedbackOverlay, 0);
    studio.elements.set(frozenBox, 0);
  };
  button(studio, "main", keys.escape, () => {
    if (escapeCloses) closeOverlay();
  });
  // As in the page: let go over the open overlay, the drag selects its box, which closes it.
  studio.onRelease = () => {
    if ((studio.elements.get(feedbackOverlay) ?? 0) > 0) closeOverlay();
  };
  return studio;
}

verifies("studio-click-test.feedback-frozen-box-step", () => {
  it("comes right after the feedback step, before Disconnect, and needs Connect Paperclip", () => {
    const ids = clickTestSteps.map((step) => step.id);
    const at = ids.indexOf("feedback-frozen-box");
    expect(ids.slice(at - 1, at + 2)).toEqual([
      "feedback-offline",
      "feedback-frozen-box",
      "disconnect",
    ]);
    expect(feedbackFrozenBox.requirements).toEqual([
      "feedback.overlay",
      "studio.src-tauri.feedback-capture",
    ]);
    expect(feedbackFrozenBox.needs).toEqual(["connect-paperclip"]);
  });

  it("passes when the box drawn over the closed menu shows a canvas the still's size", async () => {
    const studio = studioWithOverlay();
    await expect(frozenBoxOverMenu(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.clicks).toEqual(["Help", shortcut, keys.escape]);
    expect(studio.drags).toEqual([{ from: { x: 16, y: 500 }, to: { x: 256, y: 620 } }]);
    expect(studio.dragHeld).toBe(false);
    expect(studio.scripts).toEqual([[frozenBox]]);
    expect(studio.scriptBodies[0]).toContain("plugin:feedback|still");
  });

  it("fails as NO_FROZEN_BOX, with the shell's answer, when no still shows in the box", async () => {
    const studio = studioWithOverlay({
      frozen: false,
      sizes: { canvas: null, still: "not allowed: plugin:feedback|still" },
    });
    const outcome = await frozenBoxOverMenu(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "NO_FROZEN_BOX" });
    expect(outcome.note).toContain("was refused as not allowed: plugin:feedback|still");
    // Esc ends the feedback, and the held mouse is let go after it.
    expect(studio.clicks.at(-1)).toBe(keys.escape);
    expect(studio.dragHeld).toBe(false);
  });

  it("fails as NO_FROZEN_BOX when no box shows, though the page's script reads a canvas", async () => {
    const studio = studioWithOverlay({
      frozen: false,
      sizes: { canvas: { width: 2560, height: 1600 }, still: { width: 2560, height: 1600 } },
    });
    await expect(frozenBoxOverMenu(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_FROZEN_BOX",
    });
  });

  it("fails as MENU_STAYED_OPEN, before any drag, when the menu stays open under the overlay", async () => {
    const studio = studioWithOverlay({ menuCloses: false });
    await expect(frozenBoxOverMenu(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "MENU_STAYED_OPEN",
    });
    expect(studio.drags).toEqual([]);
    expect(studio.clicks.at(-1)).toBe(keys.escape);
  });

  it("fails as STILL_SIZE_DIFFERS when the canvas isn't the still's size", async () => {
    const studio = studioWithOverlay({
      sizes: { canvas: { width: 1280, height: 800 }, still: { width: 2560, height: 1600 } },
    });
    const outcome = await frozenBoxOverMenu(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "STILL_SIZE_DIFFERS" });
    expect(outcome.note).toContain("1280 × 800, the still 2560 × 1600");
  });

  it("fails as NO_STILL when the shell refuses the step's own call", async () => {
    const studio = studioWithOverlay({
      sizes: { canvas: { width: 2560, height: 1600 }, still: "gone" },
    });
    await expect(frozenBoxOverMenu(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_STILL",
    });
  });

  describe("before the overlay", () => {
    it("fails as NO_HELP_ROW with no Help in the sidebar", async () => {
      const studio = fakeStudio("Acme");
      await expect(frozenBoxOverMenu(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NO_HELP_ROW",
      });
    });

    it("fails as NO_HELP_MENU when Help opens nothing", async () => {
      const studio = studioWithOverlay({ menuOpens: false });
      await expect(frozenBoxOverMenu(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NO_HELP_MENU",
      });
    });

    it("presses Ctrl+Shift+F again while no overlay shows, then fails as NO_OVERLAY", async () => {
      const studio = studioWithOverlay({ overlayShows: false });
      await expect(frozenBoxOverMenu(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NO_OVERLAY",
      });
      expect(studio.clicks.filter((key) => key === shortcut).length).toBeGreaterThan(1);
    });
  });

  it("fails as OVERLAY_STAYED when Esc leaves the overlay open, before the release closes it", async () => {
    const studio = studioWithOverlay({ escapeCloses: false });
    await expect(frozenBoxOverMenu(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "OVERLAY_STAYED",
    });
    // Let go only after the check, the box was selected, which took the overlay away.
    expect(studio.dragHeld).toBe(false);
    expect(studio.elements.get(feedbackOverlay)).toBe(0);
  });
});
