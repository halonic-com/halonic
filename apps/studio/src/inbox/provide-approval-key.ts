import type { ServiceRegistry } from "@halonicjs/app";
import { type ApprovalKey, ApprovalKeyService } from "@halonicjs/studio-feature-inbox/api";
import type { TauriIpc } from "@halonicjs/studio-services";
import type { KeyboardPlatform } from "@halonicjs/studio-shell";

/**
 * This computer's approval key, for the Inbox's line on an approve the shell couldn't confirm
 * (`inbox.answer-refused`): the OS, so the line names its password store, and **Show folder**
 * through the shell's `approval_key_reveal`, which works the key file's path out itself.
 */
export function approvalKeyOf(ipc: TauriIpc, platform: KeyboardPlatform): ApprovalKey {
  return {
    platform,
    showKeyFolder: async () => (await ipc.invoke("approval_key_reveal")) === true,
  };
}

/** Gives the folder's Inbox this computer's approval key; only the desktop app has one. */
export function provideApprovalKey(
  services: ServiceRegistry,
  ipc: TauriIpc,
  platform: KeyboardPlatform,
): void {
  services.provide(ApprovalKeyService, approvalKeyOf(ipc, platform));
}
