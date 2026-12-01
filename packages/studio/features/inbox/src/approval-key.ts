import type { KeyboardPlatform } from "@halonicjs/studio-shell";

/**
 * What the Inbox knows of this computer's approval key, for the line on an approve the shell
 * couldn't confirm (`inbox.answer-refused`). Only the desktop app provides it: without it the line
 * names no password store and offers no **Show folder**.
 */
export interface ApprovalKey {
  /** The computer's OS, so the line names the password store the key is kept in. */
  readonly platform: KeyboardPlatform;
  /**
   * Shows the agent host's key file in the file manager, or its approvals folder when the file is
   * gone. Resolves `false` when there is neither to show.
   */
  readonly showKeyFolder?: (() => Promise<boolean>) | undefined;
}
