import { promptOn, type Surface, surfaces } from "./card-fixtures.ts";
import { askAgent, type CardRecord, type CardSetup, type SeededCard } from "./card-seed.ts";
import { type Call, fieldOf, idOf, stringField } from "./paperclip-api.ts";
import type { JoinFixture, SecretFixture, ToolFixture } from "./run-fixtures.ts";

// The kinds of `run-fixtures.ts` (HAL-19002, PR 4): seeded through the agent's run or an invite,
// and read back by their own ids.

/** A secret proposal's value: a placeholder, which Paperclip stores if the step approves it. */
const placeholderValue = "acme-click-test-placeholder";

/**
 * Seeds `fixture`'s two copies: a board policy makes its tool require approval, and the agent
 * calls it once per surface in one run. Each call posts a confirmation on the agent's chat, found
 * by the call's `message` argument.
 */
export async function seedToolCall(
  call: Call,
  setup: CardSetup,
  fixture: ToolFixture,
  wait: (milliseconds: number) => Promise<void>,
): Promise<SeededCard> {
  await call("POST", `/api/companies/${setup.companyId}/tools/policies`, {
    name: "Click test: ask first",
    policyType: "require_approval",
    priority: 10,
    selectors: { toolName: fixture.tool },
  });
  // The chat goes with each call: the run step 28's approved strategy approval wakes has no task,
  // and its gateway session would then have nowhere to post the card (HAL-22588).
  const posts = surfaces.map((surface) => ({
    tool: fixture.tool,
    parameters: { message: promptOn(fixture, surface) },
    issueId: setup.chatId,
  }));
  const chatCards = `/api/issues/${setup.chatId}/interactions`;
  const [inbox, messenger] = await askAgent(
    call,
    setup,
    { label: `${fixture.key} calls`, posts },
    async () => {
      const cards = await call("GET", chatCards);
      const found = surfaces.map((surface) => toolCardOn(cards, promptOn(fixture, surface)));
      return found.every((each) => each !== undefined) ? found : undefined;
    },
    wait,
  );
  return {
    Inbox: { issueId: setup.chatId, id: idOf(inbox) },
    Messenger: { issueId: setup.chatId, id: idOf(messenger) },
  };
}

/** The confirmation in `cards` for a tool call whose arguments hold `message`. */
function toolCardOn(cards: unknown, message: string): unknown {
  if (!Array.isArray(cards)) return undefined;
  return cards.find((card) => {
    const action = fieldOf(fieldOf(card, "payload"), "toolAction");
    const argumentsJson = fieldOf(action, "argumentsSummaryJson");
    return typeof argumentsJson === "string" && argumentsJson.includes(message);
  });
}

/** Seeds `fixture`'s two copies through the agent, in one run, each found by its reason. */
export async function seedSecretProposal(
  call: Call,
  setup: CardSetup,
  fixture: SecretFixture,
  wait: (milliseconds: number) => Promise<void>,
): Promise<SeededCard> {
  const posts = surfaces.map((surface) => ({
    path: "/api/agents/me/secret-proposals",
    body: {
      kind: "secret",
      name: secretNameOn(surface),
      value: placeholderValue,
      justification: promptOn(fixture, surface),
    },
  }));
  const [inbox, messenger] = await askAgent(
    call,
    setup,
    { label: `${fixture.key} proposals`, posts },
    async () => {
      const proposals = await call("GET", `/api/companies/${setup.companyId}/secret-proposals`);
      const found = surfaces.map((surface) =>
        Array.isArray(proposals)
          ? proposals.find((each) => fieldOf(each, "justification") === promptOn(fixture, surface))
          : undefined,
      );
      return found.every((each) => each !== undefined) ? found : undefined;
    },
    wait,
  );
  return {
    Inbox: { record: "secret-proposal", id: idOf(inbox) },
    Messenger: { record: "secret-proposal", id: idOf(messenger) },
  };
}

/** A copy's secret name, "acme/click-test-inbox": Paperclip takes a slash path, no spaces. */
export function secretNameOn(surface: Surface): string {
  return `acme/click-test-${surface.toLowerCase()}`;
}

/**
 * Seeds `fixture`'s Inbox copy: the board makes an agent invite, which the seed accepts as the
 * joining agent. Paperclip approves a join only in a company with an active CEO, so the seed adds
 * one first, an agent with nothing to run.
 */
export async function seedJoinRequest(
  call: Call,
  setup: CardSetup,
  fixture: JoinFixture,
): Promise<SeededCard> {
  const companyPath = `/api/companies/${setup.companyId}`;
  await call("POST", `${companyPath}/agents`, {
    name: "Acme Chief",
    role: "ceo",
    adapterType: "process",
    adapterConfig: { command: process.execPath, args: ["--version"] },
  });
  const invite = await call("POST", `${companyPath}/invites`, { allowedJoinTypes: "agent" });
  const request = await call("POST", `/api/invites/${stringField(invite, "token")}/accept`, {
    requestType: "agent",
    agentName: promptOn(fixture, "Inbox"),
  });
  return { Inbox: { record: "join-request", id: idOf(request) } };
}

/** How Paperclip says a join request still waits; a card step calls that `pending`. */
const joinWaiting = "pending_approval";

/**
 * A seeded secret proposal or join request as Paperclip has it now, in a card's terms: `pending`
 * until answered, then `approved` or `rejected`, with no `result`.
 */
export async function readRequest(
  call: Call,
  companyId: string,
  ref: { readonly record: "secret-proposal" | "join-request"; readonly id: string },
): Promise<CardRecord> {
  const list = ref.record === "secret-proposal" ? "secret-proposals" : "join-requests";
  const records = await call("GET", `/api/companies/${companyId}/${list}`);
  const record = Array.isArray(records) ? records.find((each) => idOf(each) === ref.id) : undefined;
  if (record === undefined) throw new Error(`Paperclip has no ${ref.record} ${ref.id}`);
  const status = stringField(record, "status");
  return { status: status === joinWaiting ? "pending" : status, result: {} };
}
