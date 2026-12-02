import type { KeyboardPlatform } from "@halonicjs/studio-shell";
import type { ApprovalKey } from "../approval-key.ts";
import { failedText, type ManualAnswer } from "./card-parts.tsx";

/**
 * The shell's refusal of a yes it couldn't confirm with its approval key (HAL-22589): the kind
 * `unconfirmed`, with why as its `reason`.
 */
const unconfirmedKind = "unconfirmed";

/** Says the other answers still go, since only a yes needs the key. */
const wayOut = "You can still choose another answer.";

/**
 * Where each OS keeps the approval key (`halonic-keychain`), and what lets Halonic read it there.
 * Without the app's {@link ApprovalKey} the OS isn't known, so the line names neither.
 */
const passwordStores: Record<KeyboardPlatform | "unknown", { store: string; step: string }> = {
  macos: { store: "the Keychain", step: "Unlock your login keychain in Keychain Access" },
  windows: {
    store: "Windows Credential Manager",
    step: "Check that you're signed in to Windows with your own account, not someone else's",
  },
  linux: { store: "your keyring", step: "Unlock your keyring, such as GNOME Keyring or KWallet" },
  unknown: { store: "your computer's password store", step: "Unlock the password store" },
};

/** What happened when the agent host keeps another computer's key, before the one step. */
const otherKeyHappened = "Halonic is set up with another computer's approval key.";

/**
 * What the person does without **Show folder**: the shell's `LOST_KEY_FIX`, with the settled
 * restart step "quit Halonic" (microcopy 4.1, HAL-22838).
 */
const otherKeyFix =
  "Quit Halonic, delete approvals/confirmer-key.json in the Halonic profile folder, and open Halonic again.";

/** The same step, with **Show folder** right after it. */
const otherKeyFixWithFolder =
  "Show the folder, quit Halonic, delete confirmer-key.json, and open Halonic again.";

/** The no-key line: the password store by name where the OS is known, and its step. */
function noKeyText(approvalKey: ApprovalKey | undefined): string {
  const { store, step } = passwordStores[approvalKey?.platform ?? "unknown"];
  return `Halonic can't read its approval key from ${store}, so it can't confirm approvals on this computer. ${step}, then quit Halonic and open it again. ${wayOut}`;
}

/**
 * The failure line for an approve the shell couldn't confirm on this computer, or `null` for any
 * other failure. The same yes is refused the same way every time, so the line says why and what to
 * do instead of offering **Try again**. For another computer's key it offers **Show folder** where
 * the app can show the key file.
 */
export function unconfirmedApprovalLine(
  error: unknown,
  approvalKey: ApprovalKey | undefined,
): ManualAnswer | null {
  if (typeof error !== "object" || error === null) return null;
  const { kind, reason } = error as { readonly kind?: unknown; readonly reason?: unknown };
  if (kind !== unconfirmedKind) return null;
  if (reason !== "other-key") {
    return { message: `${failedText} ${noKeyText(approvalKey)}`, command: undefined };
  }
  const showFolder = approvalKey?.showKeyFolder;
  if (showFolder === undefined) {
    return { message: `${failedText} ${otherKeyHappened} ${otherKeyFix}`, command: undefined };
  }
  return {
    message: `${failedText} ${otherKeyHappened} ${otherKeyFixWithFolder}`,
    command: undefined,
    showFolder,
  };
}
