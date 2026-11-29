import { type Surface, surfaces } from "./card-fixtures.ts";
import { askAgent, type CardSetup, type SeededCard } from "./card-seed.ts";
import { type Call, fieldOf, idOf } from "./paperclip-api.ts";

// A request to connect an app (HAL-21370): Paperclip's `connection_intent` card, which it posts on
// the task of the run that asks, so both copies sit on the seeded agent's chat. Halonic can't
// answer it; the person connects the app in Paperclip.

/** The app each surface's copy asks to connect: Paperclip's id for it and the name its card says. */
export const connectionApps: Readonly<
  Record<Surface, { readonly id: string; readonly name: string }>
> = {
  Inbox: { id: "github", name: "GitHub" },
  Messenger: { id: "linear", name: "Linear" },
};

/** Paperclip's kind of a card that asks to connect an app. */
const connectionKind = "connection_intent";

/**
 * Seeds the two copies: the agent asks to connect one app per surface in one run, through its
 * run's connection tools, and each request posts a card on its chat, found by the app it names.
 * A comment by a person on that task expires such a card, and each wake of the agent is one, so
 * only a card that is still pending counts: after a second wake, the second run's.
 */
export async function seedConnectionRequests(
  call: Call,
  setup: CardSetup,
  wait: (milliseconds: number) => Promise<void>,
): Promise<SeededCard> {
  const posts = surfaces.map((surface) => ({ connect: connectionApps[surface].id }));
  const chatCards = `/api/issues/${setup.chatId}/interactions`;
  const [inbox, messenger] = await askAgent(
    call,
    setup,
    { label: "connection requests", posts },
    async () => {
      const cards = await call("GET", chatCards);
      const found = surfaces.map((surface) => pendingRequestFor(cards, connectionApps[surface].id));
      return found.every((each) => each !== undefined) ? found : undefined;
    },
    wait,
  );
  return {
    Inbox: { issueId: setup.chatId, id: idOf(inbox) },
    Messenger: { issueId: setup.chatId, id: idOf(messenger) },
  };
}

/**
 * The newest pending connection card in `cards` whose payload names the app `id`, in whatever
 * letter case: Paperclip's payload holds the app's name, "GitHub", and the step checks the screen
 * for that name itself.
 */
function pendingRequestFor(cards: unknown, id: string): unknown {
  if (!Array.isArray(cards)) return undefined;
  return cards.findLast(
    (card) =>
      fieldOf(card, "kind") === connectionKind &&
      fieldOf(card, "status") === "pending" &&
      JSON.stringify(fieldOf(card, "payload") ?? {})
        .toLowerCase()
        .includes(id),
  );
}
