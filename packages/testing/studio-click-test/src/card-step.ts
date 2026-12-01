import { promptOn, type SeedFixture, type Surface, surfaces } from "./card-fixtures.ts";
import type { CardRecord, CardRef } from "./card-seed.ts";
import { messengerWindowLabel } from "./main-window.ts";
import type { Step, StepContext, StepOutcome } from "./runner.ts";
import {
  clickRow,
  clickWhenShown,
  lastWords,
  pollEveryMs,
  rowsContaining,
  waitForText,
  xpathString,
} from "./screen.ts";
import { openAppWindow } from "./steps/app-window.ts";
import { closeDialogs, onWorkspace, openPlace } from "./steps/open-demo.ts";
import { seedNames } from "./test-paperclip.ts";
import { screenText } from "./words.ts";

/**
 * How long a surface gets to show a newly seeded card. In the click test the host gets no live
 * events: the board proxy (`paperclip-board.ts`) forwards with `fetch`, which can't pass the
 * events socket's upgrade, and the stock Paperclip turns board keys away there too. So the host
 * only polls, every 2 minutes while no Studio window reports focus (`pollRates.down` in
 * `@halonicjs/host-paperclip-sync`; all windows share one focus flag), as after the account pins step opens
 * the focused apps' windows. The wait covers one such poll and a margin.
 */
export const cardWaitMs = 150_000;
/** How many times, 2 s apart, Paperclip is read for an answer the surface sent. */
const answerPolls = 15;
/** How long an open card's Back to Inbox gets to show; without an open card there's none. */
export const backWaitMs = 2_000;
/** How long a row opened by its type gets to show the copy's prompt before the next is tried. */
export const rowOpenMs = 4_000;

/**
 * What a card step clicks on one surface once its copy shows: `card` is an XPath for that copy,
 * the Inbox's open card or the Messenger's card in the chat. It fails with the code of the click
 * that didn't happen.
 */
export type AnswerClicks = (context: StepContext, card: string) => Promise<StepOutcome>;

/** What Paperclip must have once a copy is answered: undefined when it does, else what differs. */
export type AnswerCheck = (record: CardRecord) => string | undefined;

/**
 * One card kind's step: its fixture, and per surface what it clicks and what Paperclip then has.
 * A kind that shows on one surface only, such as a join request, names only that surface.
 */
export interface CardStepSpec {
  readonly id: string;
  readonly title: string;
  readonly requirements: readonly string[];
  readonly fixture: SeedFixture;
  readonly clicks: Readonly<Partial<Record<Surface, AnswerClicks>>>;
  readonly answered: Readonly<Partial<Record<Surface, AnswerCheck>>>;
  /** What a surface must still show once Paperclip has its answer, such as a sent-back approval. */
  readonly afterAnswer?: Readonly<Partial<Record<Surface, AnswerClicks>>>;
}

/**
 * A card step (HAL-19002): it seeds a copy for each surface the spec has clicks for, answers the
 * Inbox's in the main window and the Messenger's in the seeded agent's chat, and after each answer
 * reads the copy back through the test Paperclip's API. A join request has an Inbox copy alone.
 * Its own seed keeps the cards out of the Inbox until the steps that want it empty are done. A failure names the surface it happened on.
 */
export function cardStep(spec: CardStepSpec): Step {
  return {
    id: spec.id,
    title: spec.title,
    requirements: spec.requirements,
    needs: ["connect-paperclip"],
    run: async (context) => {
      const seeded = await context.paperclip.seedCard(spec.fixture).then(
        (cards) => cards,
        (error: unknown) => String(error),
      );
      if (typeof seeded === "string") return { passed: false, code: "NOT_SEEDED", note: seeded };
      // Both surfaces are tried even when the first fails: a chat holds one open yes/no card, so
      // one left unanswered here would be expired by the next step's seed, and the Messenger's
      // own result would be lost.
      const failures: { code: string; note: string }[] = [];
      for (const surface of surfaces.filter((each) => spec.clicks[each] !== undefined)) {
        const outcome = await answerOn(context, spec, surface, seeded[surface]);
        if (!outcome.passed)
          failures.push({ code: outcome.code, note: `${surface}: ${outcome.note}` });
      }
      const [first] = failures;
      if (first === undefined) return { passed: true };
      return { passed: false, code: first.code, note: failures.map((each) => each.note).join(" ") };
    },
  };
}

/** Opens one surface's copy, clicks its answer, and checks Paperclip has that answer. */
async function answerOn(
  context: StepContext,
  spec: CardStepSpec,
  surface: Surface,
  ref: CardRef | undefined,
): Promise<StepOutcome> {
  const clicks = spec.clicks[surface];
  const answered = spec.answered[surface];
  if (ref === undefined) {
    return { passed: false, code: "NOT_SEEDED", note: "No copy for this surface." };
  }
  if (clicks === undefined || answered === undefined) {
    return { passed: false, code: "NO_ANSWER_CHECK", note: "No answer check for this surface." };
  }
  const prompt = promptOn(spec.fixture, surface);
  const shown =
    surface === "Inbox"
      ? await openInInbox(context, prompt, inboxRowOf(spec.fixture))
      : await openInChat(context);
  if (!shown.passed) return shown;
  const card = await waitForText(context, cardWaitMs, (text) =>
    text.includes(prompt) ? true : undefined,
  );
  if (card.value !== true) return { passed: false, code: "NO_CARD", note: lastWords(card.text) };
  const missing = detailsOf(spec.fixture).filter((detail) => !card.text.includes(detail));
  if (missing.length > 0) {
    return { passed: false, code: "NO_DETAILS", note: `No ${missing.join(", ")}.` };
  }
  const clicked = await clicks(context, cardHolding(surface, prompt));
  if (!clicked.passed) return clicked;
  const onPaperclip = await answerOnPaperclip(context, ref, answered);
  const after = spec.afterAnswer?.[surface];
  if (!onPaperclip.passed || after === undefined) return onPaperclip;
  return after(context, cardHolding(surface, prompt));
}

/** What an open copy must show besides its prompt: an approval's own fields, a call's tool. */
export function detailsOf(fixture: SeedFixture): readonly string[] {
  return "details" in fixture ? fixture.details : [];
}

/**
 * The main window's Inbox, with the copy's row clicked open. The card step before can leave its
 * answered card open, and in the 800 px window that card hides the list, so the step goes back to
 * the list first, as the inbox answer step does (run 46006509779). A row that doesn't show its prompt is found
 * by `rowText`, then opened on the copy that shows the prompt.
 */
export async function openInInbox(
  context: StepContext,
  prompt: string,
  rowText?: string,
): Promise<StepOutcome> {
  const workspace = await onWorkspace(context);
  if (!workspace.passed) return workspace;
  await closeDialogs(context);
  if (!(await openPlace(context, screenText.inbox.text))) {
    return { passed: false, code: "NO_INBOX", note: "No Inbox in Places." };
  }
  await clickWhenShown(context, screenText.backToInbox.text, backWaitMs);
  const opened =
    rowText === undefined
      ? await clickRow(context, prompt, cardWaitMs)
      : await openRowShowing(context, rowText, prompt);
  if (opened) return { passed: true };
  const { text } = await waitForText(context, 0, () => undefined);
  // The shell log has the engine's lines up to the failure, for whoever looks into it next.
  const log = await context.shellLog();
  return { passed: false, code: "NO_ROW", note: `${lastWords(text)}\nshell.log:\n${log}` };
}

/**
 * What the Inbox rows that may hold the copy say, when its row doesn't show its prompt. An
 * approval's row says its type. The Inbox bundles an agent's open decisions, tool calls and secret
 * proposals into one row, "2 cards from Acme Clicky" (runs 46154356446 and 46207616901): a
 * decision has no task, and the others sit on the agent's chat, which the Inbox's task list leaves
 * out, so the row names the agent. A lone one's row names the agent as the one asking too.
 */
export function inboxRowOf(fixture: SeedFixture): string | undefined {
  if ("inboxRow" in fixture) return fixture.inboxRow;
  if (agentBundledRecords.has(fixture.record)) return seedNames.agent;
  return undefined;
}

/** The kinds the Inbox bundles by the agent that asks: on no task, or on the agent's chat. */
export const agentBundledRecords: ReadonlySet<SeedFixture["record"]> = new Set([
  "decision",
  "tool",
  "secret-proposal",
]);

/**
 * Opens the rows holding `rowText`, last first, until one shows `prompt`, for at most the card
 * wait. An approval's row says only its type, which both copies share, so a row that shows
 * another title is closed again with Back to Inbox. Each row opened counts its own wait against
 * the card wait, so a copy that never shows ends the search on time however many rows share the
 * text: the results are written only after the last step.
 */
export async function openRowShowing(
  context: StepContext,
  rowText: string,
  prompt: string,
): Promise<boolean> {
  const rows = rowsContaining(rowText);
  let spentMs = 0;
  while (spentMs < cardWaitMs) {
    const count = await context.driver.count(rows);
    for (let index = count; index >= 1 && spentMs < cardWaitMs; index -= 1) {
      if (await openedShowing(context, `(${rows})[${index}]`, prompt)) return true;
      spentMs += rowOpenMs + backWaitMs;
    }
    await context.sleep(pollEveryMs);
    spentMs += pollEveryMs;
  }
  return false;
}

/** Clicks `row` open and says whether it shows `prompt`; one that doesn't is closed again. */
async function openedShowing(context: StepContext, row: string, prompt: string): Promise<boolean> {
  const clicked = await context.driver.click(row).then(
    () => true,
    // A row the list dropped since it was counted is no row to open.
    () => false,
  );
  if (!clicked) return false;
  const shown = await waitForText(context, rowOpenMs, (text) =>
    text.includes(prompt) ? true : undefined,
  );
  if (shown.value === true) return true;
  await clickWhenShown(context, screenText.backToInbox.text, backWaitMs);
  return false;
}

/**
 * Halonic Messenger, with the seeded agent's chat open. Its window is found by its label: the
 * Inbox window the account pins step left open names the agent too, once a card of its is waiting (run
 * 46000541525).
 */
export async function openInChat(context: StepContext): Promise<StepOutcome> {
  const window = await openAppWindow(
    context,
    "Halonic Messenger",
    (text, label) => label === messengerWindowLabel && text.includes(seedNames.agent),
  );
  if (!window.opened) return { passed: false, code: "NO_CHAT", note: lastWords(window.text) };
  await clickRow(context, seedNames.agent, 10_000);
  return { passed: true };
}

/**
 * An XPath for the copy that holds `prompt`: the Inbox's open card is a `section`, a chat's card
 * an `article` (`messenger.inline-cards`).
 */
export function cardHolding(surface: Surface, prompt: string): string {
  const element = surface === "Inbox" ? "section" : "article";
  return `//${element}[contains(string(), ${xpathString(prompt)})]`;
}

/** Waits for Paperclip to have the copy answered, then checks it has the answer clicked. */
async function answerOnPaperclip(
  context: StepContext,
  ref: CardRef,
  check: AnswerCheck,
): Promise<StepOutcome> {
  let record = await context.paperclip.card(ref);
  for (let poll = 1; poll < answerPolls && record.status === "pending"; poll += 1) {
    await context.sleep(2_000);
    record = await context.paperclip.card(ref);
  }
  if (record.status === "pending") {
    const note = "Paperclip still has the card pending.";
    return { passed: false, code: "NOT_ANSWERED_ON_PAPERCLIP", note };
  }
  const differs = check(record);
  if (differs === undefined) return { passed: true };
  return { passed: false, code: "WRONG_ANSWER", note: differs };
}

/**
 * A check that Paperclip has the copy in `status`, with `result` holding `fields`. Only what
 * `fields` names counts: Paperclip adds its own, such as when each item verdict was given.
 */
export function answeredAs(
  status: string,
  fields: Readonly<Record<string, unknown>> = {},
): AnswerCheck {
  return (record) => {
    const found = { status: record.status, ...asObject(record.result) };
    if (holds(found, { status, ...fields })) return undefined;
    return `Paperclip has ${JSON.stringify(found)}, not ${JSON.stringify({ status, ...fields })}.`;
  };
}

function asObject(value: unknown): Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null ? { ...value } : {};
}

/**
 * Whether `found` holds `wanted`: an object every field `wanted` names, a list one element for
 * each of `wanted`'s in any order (Paperclip doesn't promise one), anything else the same value.
 */
export function holds(found: unknown, wanted: unknown): boolean {
  if (Array.isArray(wanted)) {
    if (!Array.isArray(found) || found.length !== wanted.length) return false;
    const left = [...found];
    return wanted.every((each) => {
      const at = left.findIndex((candidate) => holds(candidate, each));
      return at >= 0 && left.splice(at, 1).length === 1;
    });
  }
  if (typeof wanted === "object" && wanted !== null) {
    if (typeof found !== "object" || found === null) return false;
    return Object.entries(wanted).every(([key, value]) => holds(Reflect.get(found, key), value));
  }
  return Object.is(found, wanted);
}
