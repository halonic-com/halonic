import type { MessagingAgent, MessagingId } from "@halonicjs/ports";
import { type RefObject, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import type { Membership } from "../channel-admin.ts";
import { channelAdminWords } from "../channel-admin-words.ts";
import { MemberEdits, type MemberFocus, shows } from "../member-edits.ts";
import type { ConversationRow, Messenger } from "../messenger.ts";

const words = channelAdminWords.members;

/**
 * The Members panel's changes, as {@link MemberEdits} makes them; `onChanged` runs after each one
 * the source took, and `announce` says what changed (WCAG 4.1.3). Once the panel shows a change,
 * focus moves where it says; where that isn't under `panel`, as under a channel's box, focus goes
 * to what `fallback` selects.
 */
export function useMembers(
  messenger: Messenger,
  row: ConversationRow,
  onChanged: () => void,
  announce: (line: string) => void,
  panel: RefObject<HTMLElement | null>,
  fallback = "h3",
) {
  // Read through a ref, so a new `onChanged` or `announce` on a later draw keeps the changes made.
  const told = useRef({ onChanged, announce });
  told.current = { onChanged, announce };
  const edits = useMemo(
    () =>
      new MemberEdits(messenger.channels, {
        announce: (line) => told.current.announce(line),
        changed: () => told.current.onChanged(),
      }),
    [messenger],
  );
  const { pending, failure, busy, landed } = useSyncExternalStore(edits.subscribe, edits.snapshot);

  useEffect(() => {
    if (landed === undefined || !shows(row, landed.membership) || panel.current === null) return;
    (
      focusOf(panel.current, landed.focus) ?? panel.current.querySelector<HTMLElement>(fallback)
    )?.focus();
    edits.focused();
  }, [row, landed, panel, fallback, edits]);

  return {
    pending,
    failure,
    busy,
    makeLead: (member: MessagingId) => edits.makeLead(row, member),
    confirm: (membership: Membership) => edits.confirm(row, membership),
    cancel: () => edits.cancel(),
    add: (agent: MessagingAgent) => edits.add(row, agent),
    remove: (member: MessagingId) => edits.remove(row, member),
  };
}

/** The element under `panel` that {@link MemberFocus} names. */
function focusOf(panel: HTMLElement, focus: MemberFocus): HTMLElement | null | undefined {
  if (focus.kind === "add") return buttonNamed(panel, words.add);
  if (focus.kind === "remove") return buttonNamed(rowOf(panel, focus.member), words.remove);
  return rowOf(panel, focus.member)?.querySelector("button");
}

/** A member's row in the panel. */
function rowOf(panel: HTMLElement, member: MessagingId): HTMLElement | undefined {
  return [...panel.querySelectorAll<HTMLElement>("[data-member]")].find(
    (each) => each.getAttribute("data-member") === member,
  );
}

/** The button under `within` whose text is `label`. */
function buttonNamed(within: HTMLElement | undefined, label: string): HTMLElement | undefined {
  return [...(within?.querySelectorAll<HTMLElement>("button") ?? [])].find(
    (each) => each.textContent === label,
  );
}

/** The Members panel's changes, as {@link useMembers} gives them. */
export type MemberChanges = ReturnType<typeof useMembers>;
