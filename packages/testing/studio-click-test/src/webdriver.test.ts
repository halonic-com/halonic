import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it, vi } from "vitest";
import { command, commandTimeoutMs } from "./webdriver.ts";

/** A driver that never answers, and gives up only when the call's signal is aborted. */
const silent: typeof fetch = (_url, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
  });

verifies("studio-click-test.results", () => {
  describe("a WebDriver command that gets no answer", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it("fails naming the call, so a STEP_ERROR note says which one it was (HAL-22695)", async () => {
      const unanswered: typeof fetch = () => Promise.reject(new TypeError("fetch failed"));
      await expect(
        command("http://127.0.0.1:9515/session/s1", "DELETE", "/window", undefined, unanswered),
      ).rejects.toThrow("no answer: DELETE /window: fetch failed");
    });

    it("fails within its time limit, 120 seconds unless the caller gives another", async () => {
      vi.useFakeTimers();
      let settled = false;
      const call = command("http://127.0.0.1:9515/session/s1", "GET", "/window", undefined, silent);
      const outcome = call.catch((error: unknown) => error).finally(() => (settled = true));
      expect(commandTimeoutMs).toBe(120_000);
      await vi.advanceTimersByTimeAsync(commandTimeoutMs - 1);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(String(await outcome)).toContain("no answer: GET /window: no answer within 120 s");
    });

    it("takes a shorter limit from the caller", async () => {
      vi.useFakeTimers();
      const call = command(
        "http://127.0.0.1:9515/session/s1",
        "GET",
        "/url",
        undefined,
        silent,
        5_000,
      );
      const outcome = call.catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(5_000);
      expect(String(await outcome)).toContain("no answer: GET /url: no answer within 5 s");
    });
  });
});
