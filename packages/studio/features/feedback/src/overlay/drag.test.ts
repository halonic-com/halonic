import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { overlayScreen, releasedArea } from "./drag.ts";

verifies("feedback.overlay", () => {
  it("scales a box by the still's pixels per CSS pixel, and keeps none under 8 × 8", () => {
    const still = { width: 300, height: 150 };
    const screen = overlayScreen(still, { width: 200, height: 100 });
    expect(releasedArea(screen, { x: 10, y: 20, width: 8, height: 8 })).toEqual({
      left: 15,
      top: 30,
      width: 12,
      height: 12,
    });
    expect(releasedArea(screen, { x: 10, y: 20, width: 7, height: 50 })).toBeUndefined();
  });
});
