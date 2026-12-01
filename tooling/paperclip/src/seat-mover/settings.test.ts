import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, test } from "vitest";
import { burnRates, maxBurnPerHour, readSeatMoverSettings } from "./settings.ts";

/** The burn rates from the settings feed item f (HAL-19354, Julian's review of #7120). */
verifies("paperclip.seat-mover-checklist", () => {
  describe("burn per agent", () => {
    test("reads key=percent entries and skips the ones it can't use", () => {
      const rates = burnRates(
        [" nora = 84 ", "julian=40.5", "=10", "maya", "owen=-3", "iris=x", 7],
        {},
      );
      expect(rates).toEqual({ nora: 84, julian: 40.5 });
    });

    test("caps an absurd rate, so the agent still fits a fresh seat", () => {
      expect(burnRates(["z=1e3"], {})).toEqual({ z: maxBurnPerHour });
    });

    test("keeps the default when the setting isn't a list", () => {
      expect(burnRates("nora=84", { liam: 50 })).toEqual({ liam: 50 });
    });

    test("comes through readSeatMoverSettings", () => {
      const read = readSeatMoverSettings({ seatMover: { burnPerHour: ["nora=84"] } });
      expect(read.burnPerHour).toEqual({ nora: 84 });
    });
  });
});
