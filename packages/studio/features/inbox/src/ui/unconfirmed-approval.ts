import { failedText, type ManualAnswer } from "./card-parts.tsx";

/**
 * The shell's refusal of a yes it couldn't confirm with its approval key (HAL-22589): the kind
 * `unconfirmed`, with why as its `reason`.
 */
const unconfirmedKind = "unconfirmed";

/** What the person does when the agent host is set up with another computer's key: the shell's `LOST_KEY_FIX`. */
const otherKeyFix =
  "Close Studio, delete approvals/confirmer-key.json in the Halonic profile folder, and open Studio again.";

/** Says the other answers still go, since only a yes needs the key. */
const wayOut = "You can still choose another answer.";

const unconfirmedText = {
  "no-key": `Studio can't read its approval key from the system keychain, so it can't confirm approvals on this computer. Unlock the keychain, then close Studio and open it again. ${wayOut}`,
  "other-key": `The agent host is set up with another computer's approval key, so Studio can't confirm approvals on this computer. ${otherKeyFix} ${wayOut}`,
} as const;

/**
 * The failure line for an approve the shell couldn't confirm on this computer, or `null` for any
 * other failure. The same yes is refused the same way every time, so the line says why and what to
 * do instead of offering **Try again**.
 */
export function unconfirmedApprovalLine(error: unknown): ManualAnswer | null {
  if (typeof error !== "object" || error === null) return null;
  const { kind, reason } = error as { readonly kind?: unknown; readonly reason?: unknown };
  if (kind !== unconfirmedKind) return null;
  const text = reason === "other-key" ? unconfirmedText["other-key"] : unconfirmedText["no-key"];
  return { message: `${failedText} ${text}`, command: undefined };
}
