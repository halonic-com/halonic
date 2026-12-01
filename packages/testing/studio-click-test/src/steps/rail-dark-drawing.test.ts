import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { button, drawStyles, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { buttonLabels, screenText, settingsText } from "../words.ts";
import { railNav } from "./rail-current.ts";
import { contrast, railDarkDrawing } from "./rail-dark-drawing.ts";

const glass = `${railNav}//*[@data-rail-glass]`;
const solid = `${glass}//*[local-name()='path' and @fill='currentColor']`;
const marks = `${glass}//*[@data-rail-marks]//*[local-name()='path']`;
const dot = `${railNav}//*[@data-rail-dot]`;

/** The rail's selected drawing in dark, as the shell draws it, unless `values` says otherwise. */
function studioInDark(values: Readonly<Record<string, string>> = {}): FakeStudio {
  const studio = fakeStudio("Acme");
  const drawn = {
    fill: "rgb(10, 22, 48)",
    edge: "rgb(244, 244, 245)",
    text: "rgb(244, 244, 245)",
    dot: "rgb(255, 255, 255)",
    marks: "rgb(244, 244, 245)",
    lightMarks: "rgba(0, 0, 0, 0)",
    display: "block",
    visibility: "visible",
    ...values,
  };
  if (values["noruns"] === undefined) {
    button(studio, "main", screenText.runs.text, () => {
      if (values["nodrawing"] === undefined) {
        drawStyles(studio, solid, { fill: drawn.fill, stroke: drawn.edge });
      }
    });
  }
  button(studio, "main", screenText.places.text, () => {
    button(studio, "main", buttonLabels.settings.text, () => {
      button(studio, "main", settingsText.appearance.text, () => {
        button(studio, "main", settingsText.themeDark.text, () => {
          if (values["nodark"] !== undefined) return;
          studio.rootAttributes.set("data-theme", "dark");
          drawStyles(studio, glass, { color: drawn.text });
          drawStyles(studio, dot, {
            "background-color": drawn.dot,
            display: drawn.display,
            visibility: drawn.visibility,
          });
          drawStyles(studio, marks, { stroke: drawn.marks });
        });
        button(studio, "main", settingsText.themeLight.text, () => {
          studio.rootAttributes.set("data-theme", "light");
          drawStyles(studio, marks, { stroke: drawn.lightMarks });
        });
        button(studio, "main", settingsText.themeSystem.text, () => {
          studio.rootAttributes.delete("data-theme");
        });
      });
    });
  });
  return studio;
}

verifies("studio-click-test.rail-dark-drawing-step", () => {
  describe("the rail dark drawing step", () => {
    it("passes on the glass with a readable dot and marks, then sets Theme to System", async () => {
      const studio = studioInDark();
      await expect(railDarkDrawing.run(studio.context)).resolves.toEqual({ passed: true });
      expect(studio.rootAttributes.has("data-theme")).toBe(false);
    });

    it("passes when the edge is rgb(…) and the text colour is the same colour as rgba(…, 1)", async () => {
      const studio = studioInDark({
        edge: "rgb(249, 250, 253)",
        text: "rgba(249, 250, 253, 1)",
        marks: "rgb(249, 250, 253)",
      });
      await expect(railDarkDrawing.run(studio.context)).resolves.toEqual({ passed: true });
    });

    it.each([
      [{ fill: "rgb(244, 244, 245)" }, "RAIL_NOT_GLASS"],
      [{ edge: "rgb(10, 22, 48)" }, "RAIL_EDGE"],
      [{ edge: "rgb(249, 250, 253)", text: "rgba(249, 250, 253, 0.5)" }, "RAIL_EDGE"],
      [{ dot: "rgb(13, 28, 62)" }, "RAIL_DOT_UNSEEN"],
      [{ display: "none" }, "RAIL_DOT_UNSEEN"],
      [{ visibility: "hidden" }, "RAIL_DOT_UNSEEN"],
      [{ marks: "rgba(0, 0, 0, 0)" }, "RAIL_MARKS_UNSEEN"],
      [{ marks: "rgba(244, 244, 245, 0.05)" }, "RAIL_MARKS_UNSEEN"],
      [{ lightMarks: "rgb(10, 22, 48)" }, "RAIL_MARKS_SHOWN"],
    ])("fails %j as %s, and still sets Theme to System", async (values, code) => {
      const studio = studioInDark(values);
      await expect(railDarkDrawing.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code,
      });
      expect(studio.rootAttributes.has("data-theme")).toBe(false);
    });

    it("fails as NO_RAIL_DRAWING when no drawing shows after Runs is clicked", async () => {
      const studio = studioInDark({ nodrawing: "1" });
      await expect(railDarkDrawing.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NO_RAIL_DRAWING",
      });
    });

    it("fails as NO_RAIL_DRAWING without a Runs entry to click", async () => {
      const studio = studioInDark({ noruns: "1" });
      await expect(railDarkDrawing.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "NO_RAIL_DRAWING",
        note: expect.stringContaining("no Runs entry"),
      });
      expect(studio.rootAttributes.has("data-theme")).toBe(false);
    });

    it("fails as THEME_NOT_APPLIED when Dark doesn't apply, and still picks System last", async () => {
      const studio = studioInDark({ nodark: "1" });
      await expect(railDarkDrawing.run(studio.context)).resolves.toMatchObject({
        passed: false,
        code: "THEME_NOT_APPLIED",
      });
      expect(studio.clicks.at(-1)).toBe(settingsText.themeSystem.text);
    });

    it("reads white on the glass at 3:1 or more, and a clear colour as none", () => {
      expect(contrast("rgb(255, 255, 255)", "rgb(10, 22, 48)")).toBeGreaterThan(3);
      expect(contrast("rgba(0, 0, 0, 0)", "rgb(10, 22, 48)")).toBe(0);
      expect(contrast("rgba(244, 244, 245, 0.05)", "rgb(10, 22, 48)")).toBeLessThan(3);
    });
  });
});
