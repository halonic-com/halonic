import type { InboxItem, InboxItemKind, InboxWebLink } from "@halonicjs/ports";

/**
 * The badge each card kind gets (requirement `paperclip-client.item-kinds`, HAL-19491). A card
 * that pins a stepper becomes an `action` once it is served (`steppers.ts`); a kind not listed
 * here gets no kind, so apps work it out from its fields.
 */
const cardItemKinds: ReadonlyMap<string, InboxItemKind> = new Map([
  ["request_confirmation", "approval"],
  ["request_item_verdicts", "approval"],
  ["ask_user_questions", "question"],
  ["request_checkbox_confirmation", "question"],
  ["suggest_tasks", "question"],
  ["connection_intent", "elsewhere"],
]);

/** `{ kind }` for a card kind with a badge, else nothing. */
export function itemKindOf(kind: string): Pick<InboxItem, "kind"> {
  const itemKind = cardItemKinds.get(kind);
  return itemKind === undefined ? {} : { kind: itemKind };
}

/** Whether a card of `kind` is answered only in Paperclip's own flow, as a `connection_intent` card is. */
export function answeredOnlyInPaperclip(kind: string): boolean {
  return kind === "connection_intent";
}

/**
 * `{ answerElsewhere }` for a card answered only in Paperclip's own flow: it links to its task's
 * page there. Such a card without an `https` page, such as on a plain `http` connection, is left
 * out of the Inbox (`cardToItem`), since there is nowhere to answer it.
 */
export function answerElsewhereOf(
  kind: string,
  webLink: InboxWebLink | undefined,
): Pick<InboxItem, "answerElsewhere"> {
  return answeredOnlyInPaperclip(kind) && webLink !== undefined
    ? { answerElsewhere: { link: webLink.link } }
    : {};
}
