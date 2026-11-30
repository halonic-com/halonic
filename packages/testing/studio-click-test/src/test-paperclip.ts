import { writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { seedCannotRunCard } from "./cannot-run-seed.ts";
import type { SeedFixture } from "./card-fixtures.ts";
import {
  type CardRecord,
  type CardRef,
  type CardSetup,
  cardAgentConfig,
  readCard,
  type SeededCard,
  seedCard,
} from "./card-seed.ts";
import { seedConnectionRequests } from "./connection-seed.ts";
import { api, type Call, idOf, stringField } from "./paperclip-api.ts";
import { readRecord, seedApproval, seedDecision } from "./record-seed.ts";
import { readRequest, seedJoinRequest, seedSecretProposal, seedToolCall } from "./run-seed.ts";

/** The names the seed gives the throwaway Paperclip's records, which the steps look for. */
export const seedNames = {
  company: "Acme Click Test",
  agent: "Acme Clicky",
  /** The task's project, so the Inbox draws its "Project" line (HAL-21959). */
  project: "Acme Studio",
  task: "Acme: answer the click test",
  card: "Acme click-test card",
  cardType: "approve_ceo_strategy",
  /** Three more agents with a chat each, so a step can fill the 3 pins and try a 4th. */
  otherAgents: ["Acme Ledger", "Acme Scout", "Acme Tally"],
  /**
   * A channel and its lead and one more member (HAL-20212). They are agents of their own that no
   * step looks up by name, so the channel's row (which names whoever works) never stands in for a
   * chat's row.
   */
  channel: "Acme Channel",
  channelMembers: ["Acme Helm", "Acme Rudder"],
} as const;

/** The seeded records' ids. */
export interface Seeded {
  readonly companyId: string;
  readonly approvalId: string;
  /** The seeded agent, whose chat the Messenger's copies are in. */
  readonly agentId: string;
  readonly chatId: string;
  /** The file the seeded agent reads the cards it posts on its chat from (`card-agent.ts`). */
  readonly cardsFile: string;
}

/** What the steps read back from the throwaway Paperclip, past Studio, to check a click landed. */
export interface TestPaperclip {
  readonly seeded: Seeded;
  /** The seeded card's status, such as `pending` or `approved`. */
  approvalStatus(): Promise<string>;
  /** The bodies of the comments on the seeded chat. */
  chatComments(): Promise<readonly string[]>;
  /** Whether the key Studio signed in with still works; undefined when Studio sent none. */
  studioKeyWorks(): Promise<boolean | undefined>;
  /** Seeds a card kind's copies (HAL-19002), one per surface it shows on. */
  seedCard(fixture: SeedFixture): Promise<SeededCard>;
  /** Seeds an Inbox card pinning a stepper request Halonic can't run (HAL-21313). */
  seedCannotRunCard(): Promise<CardRef>;
  /** Has the seeded agent ask to connect an app per surface (HAL-21370); both cards sit on its chat. */
  seedConnectionRequests(): Promise<SeededCard>;
  /** One seeded copy as Paperclip has it now. */
  card(ref: CardRef): Promise<CardRecord>;
}

/**
 * The other agents' adapter config: Node runs an empty script, so a wake posts nothing. They only
 * need a chat for the pins step (HAL-21348), and `card-agent.ts` empties the cards file in
 * whichever run reads it, so it stays the seeded agent's alone.
 */
const quietAgentConfig: Readonly<Record<string, unknown>> = {
  command: process.execPath,
  args: ["-e", ""],
};

/**
 * Seeds the throwaway Paperclip at `target` (loopback, `local_trusted`, so no
 * key) with a company, a task, a board card on that task and a chat with an
 * agent, and a chat with each of three more agents. Agent Chat is an
 * experimental setting, so the seed turns it on. The agent's command posts the
 * cards the card steps ask for in `cardsFile`, none yet; the other three's
 * commands post nothing. It also seeds a channel of two more quiet agents, with no chat of their
 * own, for the Messenger's channel picture (HAL-20212).
 */
export async function seedPaperclip(target: string, cardsFile: string): Promise<Seeded> {
  await writeFile(cardsFile, "[]");
  const call = api(target);
  await call("PATCH", "/api/instance/settings/experimental", { enableAgentChat: true });
  const company = await call("POST", "/api/companies", { name: seedNames.company });
  const companyId = idOf(company);
  const companyPath = `/api/companies/${companyId}`;
  await call("PATCH", companyPath, { requireBoardApprovalForNewAgents: false });
  // A message wakes the agent, and its command posts only the cards a card step asked for.
  const agent = await call("POST", `${companyPath}/agents`, {
    name: seedNames.agent,
    adapterType: "process",
    adapterConfig: cardAgentConfig(cardsFile),
  });
  const project = await call("POST", `${companyPath}/projects`, { name: seedNames.project });
  const task = await call("POST", `${companyPath}/issues`, {
    title: seedNames.task,
    projectId: idOf(project),
  });
  const approval = await call("POST", `${companyPath}/approvals`, {
    type: seedNames.cardType,
    payload: { title: seedNames.card, plan: seedNames.card },
    issueIds: [idOf(task)],
  });
  const chat = await call("POST", `${companyPath}/chats/${idOf(agent)}`);
  for (const name of seedNames.otherAgents) {
    const other = await call("POST", `${companyPath}/agents`, {
      name,
      adapterType: "process",
      adapterConfig: quietAgentConfig,
    });
    await call("POST", `${companyPath}/chats/${idOf(other)}`);
  }
  const members: string[] = [];
  for (const name of seedNames.channelMembers) {
    const member = await call("POST", `${companyPath}/agents`, {
      name,
      adapterType: "process",
      adapterConfig: quietAgentConfig,
    });
    members.push(idOf(member));
  }
  await seedChannel(call, companyPath, members);
  return {
    companyId,
    approvalId: idOf(approval),
    agentId: idOf(agent),
    chatId: idOf(chat),
    cardsFile,
  };
}

/**
 * Seeds the channel `seedNames.channel` the way Halonic makes one
 * (`paperclip-client.channel-membership`): a parent task with the `channel` tag and a members
 * line naming the lead and the other members.
 */
async function seedChannel(
  call: Call,
  companyPath: string,
  members: readonly string[],
): Promise<void> {
  const label = await call("POST", `${companyPath}/labels`, { name: "channel", color: "#6366f1" });
  const line = `<!-- halonic-channel ${JSON.stringify({ lead: members[0], members })} -->`;
  await call("POST", `${companyPath}/issues`, {
    title: seedNames.channel,
    description: `A channel in Halonic.\n\n${line}`,
    labelIds: [idOf(label)],
    status: "backlog",
  });
}

/** The checks on the seeded records, with the key Studio last sent through the proxy. */
export function testPaperclip(
  target: string,
  seeded: Seeded,
  studioKey: () => string | undefined,
): TestPaperclip {
  const call = api(target);
  return {
    seeded,
    approvalStatus: async () => {
      const approval = await call("GET", `/api/approvals/${seeded.approvalId}`);
      return stringField(approval, "status");
    },
    chatComments: async () => {
      const comments = await call("GET", `/api/issues/${seeded.chatId}/comments`);
      return Array.isArray(comments) ? comments.map((comment) => stringField(comment, "body")) : [];
    },
    studioKeyWorks: async () => {
      const key = studioKey();
      if (key === undefined) return undefined;
      const answer = await fetch(`${target.replace(/\/$/, "")}/api/cli-auth/me`, {
        headers: { authorization: `Bearer ${key}` },
      });
      if (answer.status === 401) return false;
      if (!answer.ok) throw new Error(`GET /api/cli-auth/me: HTTP ${answer.status}`);
      // The test Paperclip is `local_trusted`: a loopback call whose key it doesn't accept still
      // answers 200, as the implicit local board. Only `board_key` says the key itself worked.
      return stringField(await answer.json(), "source") === "board_key";
    },
    seedCard: (fixture) => seedAny(call, seeded, fixture),
    seedCannotRunCard: () => seedCannotRunCard(call, seeded.companyId),
    seedConnectionRequests: () =>
      seedConnectionRequests(call, seeded, (milliseconds) => wait(milliseconds)),
    card: (ref) => readAny(call, seeded.companyId, ref),
  };
}

/** Seeds `fixture` the way its record needs: a card on a task, or a record of its own. */
function seedAny(call: Call, setup: CardSetup, fixture: SeedFixture): Promise<SeededCard> {
  const pause = (milliseconds: number) => wait(milliseconds);
  switch (fixture.record) {
    case "approval":
      return seedApproval(call, setup, fixture);
    case "decision":
      return seedDecision(call, setup, fixture, pause);
    case "tool":
      return seedToolCall(call, setup, fixture, pause);
    case "secret-proposal":
      return seedSecretProposal(call, setup, fixture, pause);
    case "join-request":
      return seedJoinRequest(call, setup, fixture);
    default:
      return seedCard(call, setup, fixture, pause);
  }
}

/** One seeded copy as Paperclip has it now, read the way its record is. */
function readAny(call: Call, companyId: string, ref: CardRef): Promise<CardRecord> {
  if (!("record" in ref)) return readCard(call, ref);
  const { record, id } = ref;
  if (record === "approval" || record === "decision") return readRecord(call, { record, id });
  return readRequest(call, companyId, { record, id });
}
