import type { InboxItem, InboxItemKind, InboxWebLink } from "@halonicjs/ports";
import { connectionCardKind } from "./connection-card.ts";
import { paperclipSite } from "./web-links.ts";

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
  [connectionCardKind, "elsewhere"],
]);

/** `{ kind }` for a card kind with a badge, else nothing. */
export function itemKindOf(kind: string): Pick<InboxItem, "kind"> {
  const itemKind = cardItemKinds.get(kind);
  return itemKind === undefined ? {} : { kind: itemKind };
}

/**
 * `{ answerElsewhere }` for a card answered only in Paperclip's own flow: a `connection_intent`
 * card names Paperclip, and links to its task's page there when it has one. Without an `https`
 * page, such as on a plain `http` connection, it names the site alone, so apps still show no way
 * to answer it (requirement `paperclip-client.connection-cards`).
 */
export function answerElsewhereOf(
  kind: string,
  webLink: InboxWebLink | undefined,
): Pick<InboxItem, "answerElsewhere"> {
  if (kind !== connectionCardKind) return {};
  return {
    answerElsewhere: {
      ...(webLink === undefined ? {} : { link: webLink.link }),
      site: paperclipSite,
    },
  };
}
