import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it, vi } from "vitest";
import { parseWindowRequest, takeWindowRequest } from "./window-request.ts";

verifies("studio.focused-app-window", () => {
  describe("parseWindowRequest", () => {
    it("reads the workspace an app window was opened on, or the item sent to Studio's window", () => {
      expect(parseWindowRequest({ workspace: "/work/acme" })).toEqual({ workspace: "/work/acme" });
      expect(parseWindowRequest({ item: "run:acme-7" })).toEqual({ item: "run:acme-7" });
    });

    it("reads nothing else", () => {
      for (const raw of [null, undefined, "/work/acme", { workspace: "" }, { workspace: 7 }, {}]) {
        expect(parseWindowRequest(raw)).toEqual({});
      }
    });
  });

  describe("takeWindowRequest", () => {
    it("asks the shell through take_window_request", async () => {
      const invoke = vi.fn(async () => ({ workspace: "/work/acme" }));
      await expect(takeWindowRequest({ invoke })).resolves.toEqual({ workspace: "/work/acme" });
      expect(invoke).toHaveBeenCalledWith("take_window_request");
    });

    it("opens as without a request when the shell can't answer, saying why", async () => {
      const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const invoke = vi.fn(async () => Promise.reject(new Error("no such command")));
      await expect(takeWindowRequest({ invoke })).resolves.toEqual({});
      expect(errors).toHaveBeenCalledOnce();
      errors.mockRestore();
    });
  });
});
