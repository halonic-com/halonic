import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { command } from "./webdriver.ts";

verifies("studio-click-test.results", () => {
  describe("a WebDriver command that gets no answer", () => {
    it("fails naming the call, so a STEP_ERROR note says which one it was (HAL-22695)", async () => {
      const unanswered: typeof fetch = () => Promise.reject(new TypeError("fetch failed"));
      await expect(
        command("http://127.0.0.1:9515/session/s1", "DELETE", "/window", undefined, unanswered),
      ).rejects.toThrow("no answer: DELETE /window: fetch failed");
    });

    it("gives the driver a time limit for every call", async () => {
      let signal: AbortSignal | null | undefined;
      const answering: typeof fetch = (_url, init) => {
        signal = init?.signal;
        return Promise.resolve(Response.json({ value: ["w1"] }));
      };
      const value = await command(
        "http://127.0.0.1:9515/session/s1",
        "GET",
        "/window/handles",
        undefined,
        answering,
      );
      expect(value).toEqual(["w1"]);
      expect(signal).toBeInstanceOf(AbortSignal);
    });
  });
});
