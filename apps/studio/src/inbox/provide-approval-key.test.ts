import { ServiceRegistry } from "@halonicjs/app";
import { ApprovalKeyService } from "@halonicjs/studio-feature-inbox/api";
import type { TauriIpc } from "@halonicjs/studio-services";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it, vi } from "vitest";
import { approvalKeyOf, provideApprovalKey } from "./provide-approval-key.ts";

/** A shell whose `approval_key_reveal` answers `answer`. */
function shellAnswering(answer: () => Promise<unknown>) {
  const invoke = vi.fn((_command: string, _args?: Record<string, unknown>) => answer());
  const ipc: TauriIpc = { invoke };
  return { ipc, invoke };
}

verifies("inbox.answer-refused", () => {
  describe("provideApprovalKey", () => {
    it("gives the Inbox the computer's OS", () => {
      const services = new ServiceRegistry();
      provideApprovalKey(services, shellAnswering(async () => true).ipc, "windows");

      expect(services.get(ApprovalKeyService).platform).toBe("windows");
    });

    it("shows the key folder through the shell, naming no path", async () => {
      const { ipc, invoke } = shellAnswering(async () => true);

      expect(await approvalKeyOf(ipc, "macos").showKeyFolder?.()).toBe(true);
      expect(invoke).toHaveBeenCalledWith("approval_key_reveal");
    });

    it("says there was nothing to show when the shell found neither file nor folder", async () => {
      const { ipc } = shellAnswering(async () => false);

      expect(await approvalKeyOf(ipc, "linux").showKeyFolder?.()).toBe(false);
    });

    it("passes the shell's refusal on, so the card can say why", async () => {
      const { ipc } = shellAnswering(() => Promise.reject("the file manager couldn't show it"));

      await expect(approvalKeyOf(ipc, "linux").showKeyFolder?.()).rejects.toBe(
        "the file manager couldn't show it",
      );
    });
  });
});
