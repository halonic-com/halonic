import type {
  InboxAnswer,
  InboxClosedReason,
  InboxItem,
  InboxItemKind,
  InboxItemOption,
  InboxItemState,
  InboxQuestion,
  InboxWebLink,
  MessagingId,
} from "@halonicjs/ports";
import { approvalRisk } from "./approval-risk.ts";
import { approvalQuestion, asksToRunTool, confirmationQuestion } from "./approval-text.ts";
import { approvalWords } from "./approval-words.ts";
import { budgetOverrideType } from "./budget-amount.ts";
import {
  listCardAnswerOf,
  listCardAnswerRequest,
  listCardKinds,
  listCardQuestions,
} from "./card-kinds.ts";
import {
  cardQuestions,
  questionOptions,
  questionsAnswerBody,
  questionsAnswerOf,
} from "./card-questions.ts";
import { asList, asRecord, asRecords, field, type JsonRecord, text } from "./json.ts";
import { authorOf, fullLinksOf, type MapContext, timeOf } from "./map.ts";
import type { PaperclipRequestName } from "./requests.ts";
import { cardApprovesProposal, cardReach, hireReach } from "./risky-reach.ts";

/** The request that answers a card or an approval, and its body. */
export interface AnswerRequest {
  name: PaperclipRequestName;
  body: Readonly<Record<string, unknown>>;
}

/** Card states that are an answer. */
const answeredStates: ReadonlySet<string> = new Set(["accepted", "rejected", "answered"]);

/**
 * Card states that ended without an answer, and how the port says each
 * (`paperclip-client.closed-items`). A failed card ended without a decision too, so for the
 * person it reads as cancelled (Liam on HAL-19496).
 */
const closedReasons: ReadonlyMap<string, InboxClosedReason> = new Map([
  ["cancelled", "cancelled"],
  ["failed", "cancelled"],
  ["expired", "expired"],
]);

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
function itemKindOf(kind: string): Pick<InboxItem, "kind"> {
  const itemKind = cardItemKinds.get(kind);
  return itemKind === undefined ? {} : { kind: itemKind };
}

/**
 * `{ answerElsewhere }` for a card answered only in Paperclip's own flow: a `connection_intent`
 * card links to its task's page there. Without an `https` page, such as on a plain `http`
 * connection, it gets none.
 */
function answerElsewhereOf(
  kind: string,
  webLink: InboxWebLink | undefined,
): Pick<InboxItem, "answerElsewhere"> {
  return kind === "connection_intent" && webLink !== undefined
    ? { answerElsewhere: { link: webLink.link } }
    : {};
}

/** The one question of an `ask_user_questions` card, when it has exactly one. */
function onlyQuestion(payload: JsonRecord | undefined): JsonRecord | undefined {
  const questions = asRecords(field(payload, "questions"));
  return questions.length === 1 ? questions[0] : undefined;
}

function questionOf(kind: string, record: JsonRecord, payload: JsonRecord | undefined): string {
  if (kind === "suggest_tasks") {
    const title = text(record, "title") ?? "";
    const summary = text(record, "summary");
    return summary === undefined ? title : `${title}\n\n${summary}`;
  }
  if (kind === "ask_user_questions") {
    const prompts = asRecords(field(payload, "questions")).flatMap(
      (question) => text(question, "prompt") ?? [],
    );
    return prompts.join("\n\n");
  }
  return confirmationQuestion(payload);
}

function optionsOf(kind: string, payload: JsonRecord | undefined): InboxItemOption[] {
  if (kind === "request_confirmation") {
    return [
      { id: "accept", label: text(payload, "acceptLabel") ?? "Accept" },
      {
        id: "reject",
        label: text(payload, "rejectLabel") ?? "Reject",
        // Only the label is the agent's; the option itself is Paperclip's reject, which runs nothing.
        declines: true,
        ...rejectNote(payload),
      },
    ];
  }
  if (kind === "ask_user_questions") {
    return questionOptions(onlyQuestion(payload));
  }
  // Checkbox, verdict and task cards ask `questions` instead (`card-kinds.ts`).
  return [];
}

/** The reason field a confirmation's Reject needs when Paperclip refuses a reject without one. */
function rejectNote(
  payload: JsonRecord | undefined,
): Pick<InboxItemOption, "noteRequired" | "noteLabel"> {
  if (field(payload, "rejectRequiresReason") !== true) {
    return {};
  }
  return {
    noteRequired: true,
    noteLabel: text(payload, "rejectReasonLabel") ?? approvalWords.rejectReason,
  };
}

/**
 * What the person answered, from a resolved card's status and result. A card
 * that asks `questions` reads back as an `answers` answer with every question's options.
 */
function answerOf(
  kind: string,
  status: string,
  result: JsonRecord | undefined,
  asksQuestions: boolean,
): InboxAnswer {
  if (listCardKinds.has(kind)) {
    return listCardAnswerOf(kind, status, result);
  }
  if (asksQuestions) {
    return questionsAnswerOf(result);
  }
  if (status === "accepted" || status === "rejected") {
    const note = text(result, "reason");
    const option = status === "accepted" ? "accept" : "reject";
    return note === undefined ? { kind: "option", option } : { kind: "option", option, note };
  }
  const first = asRecords(field(result, "answers"))[0];
  const option = asList(field(first, "optionIds"))[0];
  if (typeof option === "string") {
    return { kind: "option", option };
  }
  return { kind: "reply", text: text(first, "otherText") ?? text(result, "summaryMarkdown") ?? "" };
}

/** A resolved card's or approval's state, from who resolved it and when. */
export function answeredState(
  context: MapContext,
  record: JsonRecord,
  answer: InboxAnswer,
): Extract<InboxItemState, { kind: "answered" }> {
  return {
    kind: "answered",
    by: authorOf(
      context,
      text(record, "resolvedByAgentId"),
      text(record, "resolvedByUserId") ?? text(record, "decidedByUserId"),
    ),
    answer,
    answeredAt:
      text(record, "resolvedAt") ??
      text(record, "decidedAt") ??
      context.readAt ??
      timeOf(record, "decidedAt"),
  };
}

/**
 * A resolved card's state when it ended without an answer, from its reason, when it ended
 * and, only when Paperclip names one, who ended it.
 */
export function closedState(
  context: MapContext,
  record: JsonRecord,
  reason: InboxClosedReason,
): InboxItemState {
  const agentId = text(record, "resolvedByAgentId");
  const userId = text(record, "resolvedByUserId") ?? text(record, "decidedByUserId");
  const closedAt =
    text(record, "resolvedAt") ??
    text(record, "updatedAt") ??
    context.readAt ??
    timeOf(record, "createdAt");
  if (agentId === undefined && userId === undefined) {
    return { kind: "closed", reason, closedAt };
  }
  return { kind: "closed", reason, closedAt, by: authorOf(context, agentId, userId) };
}

/** A card's state from its Paperclip status; `undefined` for a status Halonic doesn't know. */
function cardState(
  context: MapContext,
  record: JsonRecord,
  answer: () => InboxAnswer,
): InboxItemState | undefined {
  const status = text(record, "status") ?? "";
  if (status === "pending") return { kind: "open" };
  if (answeredStates.has(status)) return answeredState(context, record, answer());
  const reason = closedReasons.get(status);
  return reason === undefined ? undefined : closedState(context, record, reason);
}

/**
 * A card on task `task` as an inbox item, or `undefined` when it isn't the person's to answer:
 * addressed to an agent, or in a status Halonic doesn't know. `webLink` is the task's page in
 * Paperclip, where a card Halonic can't answer is answered.
 */
export function cardToItem(
  context: MapContext,
  task: string,
  record: JsonRecord,
  webLink?: InboxWebLink,
): InboxItem | undefined {
  const id = text(record, "id");
  const kind = text(record, "kind") ?? "";
  const status = text(record, "status") ?? "";
  if (id === undefined || text(record, "addresseeAgentId") !== undefined) {
    return undefined;
  }
  const payload = asRecord(field(record, "payload"));
  const result = asRecord(field(record, "result"));
  const questions = questionsOf(kind, record, payload, result);
  const state = cardState(context, record, () =>
    answerOf(kind, status, result, questions !== undefined),
  );
  if (state === undefined) {
    return undefined;
  }
  const reach = cardReach(payload);
  return {
    id: context.ids.make("card", task, id),
    source: context.ids.source(),
    from: authorOf(context, text(record, "createdByAgentId"), text(record, "createdByUserId")),
    question: fullLinksOf(context, questionOf(kind, record, payload)),
    options: questions === undefined ? optionsOf(kind, payload) : [],
    ...(questions === undefined ? {} : { questions }),
    ...itemKindOf(kind),
    ...answerElsewhereOf(kind, webLink),
    work: context.ids.make("task", task),
    // A card asks a question in words and changes no one's rights, unless it lets an agent run a
    // tool or its Accept approves a secret proposal (`paperclip-client.risky-reach`).
    risk: asksToRunTool(payload) || cardApprovesProposal(payload) ? "risky" : "normal",
    ...(reach === undefined ? {} : { reach }),
    createdAt: timeOf(record, "createdAt"),
    // The Inbox adds the files of the card's task (`card-files.ts`).
    attachments: [],
    state,
  };
}

/** A card's `questions`: a question card's when it asks several, a checkbox, verdict or task card's always. */
function questionsOf(
  kind: string,
  record: JsonRecord,
  payload: JsonRecord | undefined,
  result: JsonRecord | undefined,
): InboxQuestion[] | undefined {
  if (listCardKinds.has(kind)) {
    const prompt = text(payload, "prompt") ?? text(record, "title") ?? "";
    // An answered card keeps every item, so its record can name each verdict by its item.
    const partial = text(record, "status") === "pending" ? result : undefined;
    return listCardQuestions(kind, payload, partial, prompt);
  }
  return kind === "ask_user_questions" ? cardQuestions(payload) : undefined;
}

/**
 * The request that gives `answer` to card `record`, or `undefined` when the
 * card can't take that answer here: a written reply to a confirmation, an
 * option the card doesn't offer, an `action-result`, an `answers` answer to a
 * card without `questions` (or an option or reply to one with them, or answers
 * that don't fit them), a checkbox, verdict or task answer that doesn't fit
 * (`card-kinds.ts`), or a kind answered only in Paperclip.
 */
export function cardAnswerRequest(
  record: JsonRecord,
  answer: InboxAnswer,
): AnswerRequest | undefined {
  const kind = text(record, "kind") ?? "";
  const payload = asRecord(field(record, "payload"));
  if (listCardKinds.has(kind)) {
    return listCardAnswerRequest(kind, payload, asRecord(field(record, "result")), answer);
  }
  const questions = kind === "ask_user_questions" ? cardQuestions(payload) : undefined;
  if (questions !== undefined || answer.kind === "answers") {
    const body =
      questions !== undefined && answer.kind === "answers"
        ? questionsAnswerBody(questions, answer)
        : undefined;
    return body === undefined ? undefined : { name: "respondToCard", body };
  }
  if (answer.kind === "action-result") {
    return undefined;
  }
  if (kind === "request_confirmation") {
    return answer.kind === "option" ? confirmationRequest(payload, answer) : undefined;
  }
  return kind === "ask_user_questions" ? oneQuestionRequest(payload, answer) : undefined;
}

/** The request that accepts or rejects a confirmation card, or `undefined` for another option. */
function confirmationRequest(
  payload: JsonRecord | undefined,
  answer: Extract<InboxAnswer, { kind: "option" }>,
): AnswerRequest | undefined {
  if (answer.option === "accept") {
    return { name: "acceptCard", body: {} };
  }
  if (answer.option !== "reject") {
    return undefined;
  }
  if (answer.note !== undefined) {
    return { name: "rejectCard", body: { reason: answer.note } };
  }
  // Paperclip refuses a reject without a reason when the card asks for one.
  return field(payload, "rejectRequiresReason") === true
    ? undefined
    : { name: "rejectCard", body: {} };
}

/** The request that answers a card's one single-select question with an option it offers or a reply. */
function oneQuestionRequest(
  payload: JsonRecord | undefined,
  answer: Extract<InboxAnswer, { kind: "option" | "reply" }>,
): AnswerRequest | undefined {
  const questionId = text(onlyQuestion(payload), "id");
  if (questionId === undefined) {
    return undefined;
  }
  if (answer.kind === "reply") {
    return {
      name: "respondToCard",
      body: { answers: [{ questionId, optionIds: [], otherText: answer.text }] },
    };
  }
  const offered = optionsOf("ask_user_questions", payload).some(
    (option) => option.id === answer.option,
  );
  if (!offered) {
    return undefined;
  }
  const otherText = answer.note === undefined ? {} : { otherText: answer.note };
  return {
    name: "respondToCard",
    body: { answers: [{ questionId, optionIds: [answer.option], ...otherText }] },
  };
}

// Reject and Request changes grant nothing, so they skip the desktop's confirmation
// (`paperclip-client.declining-options`).
const approvalOptions: readonly InboxItemOption[] = [
  { id: "approve", label: approvalWords.approve },
  { id: "reject", label: approvalWords.reject, declines: true },
  {
    id: "request-changes",
    label: approvalWords.requestChanges,
    declines: true,
    // Request changes tells the agent what to change, so it is sent only with a note.
    noteRequired: true,
    noteLabel: approvalWords.whatShouldChange,
  },
];

/**
 * A budget override's options (`paperclip-client.budget-incidents`): Approve raises the limit, so
 * it is sent only with the new limit the person writes in its field.
 */
const budgetOverrideOptions: readonly InboxItemOption[] = approvalOptions.map((option) =>
  option.id === "approve"
    ? { ...option, noteRequired: true, noteLabel: approvalWords.newLimit }
    : option,
);

/** How a decided approval was answered; a `revision_requested` one waits on the agent that asked. */
const decidedOptions: ReadonlyMap<string, string> = new Map([
  ["approved", "approve"],
  ["rejected", "reject"],
  ["revision_requested", "request-changes"],
]);

/** The option of an approval that was sent back to the agent that asked, not settled. */
const sentBackOption = "request-changes";

/** A Paperclip approval as an inbox item; `work` is the first task it is linked to. */
export function approvalToItem(
  context: MapContext,
  record: JsonRecord,
  work: MessagingId | undefined,
): InboxItem | undefined {
  const id = text(record, "id");
  if (id === undefined) {
    return undefined;
  }
  // The type comes from Paperclip and says what approving does (hire an agent, change a budget).
  // The title and summary come from the agent that asks, so they never stand in for the type.
  const type = text(record, "type");
  const status = text(record, "status") ?? "";
  const decided = decidedOptions.get(status);
  const closed = closedReasons.get(status);
  const note = text(record, "decisionNote");
  const payload = asRecord(field(record, "payload"));
  const reach = type === "hire_agent" ? hireReach(payload) : undefined;
  return {
    id: context.ids.make("approval", id),
    source: context.ids.source(),
    from: authorOf(context, text(record, "requestedByAgentId"), text(record, "requestedByUserId")),
    question: fullLinksOf(context, approvalQuestion(type, payload)),
    options: type === budgetOverrideType ? budgetOverrideOptions : approvalOptions,
    kind: "approval",
    ...(work === undefined ? {} : { work }),
    risk: approvalRisk(type),
    ...(reach === undefined ? {} : { reach }),
    createdAt: timeOf(record, "createdAt"),
    // The Inbox adds the files of the card's task (`card-files.ts`).
    attachments: [],
    state: approvalState(context, record, { decided, closed, note }),
  };
}

/** An approval's state: answered with the option it was decided with, closed, or else open. */
function approvalState(
  context: MapContext,
  record: JsonRecord,
  ended: {
    decided?: string | undefined;
    closed?: InboxClosedReason | undefined;
    note?: string | undefined;
  },
): InboxItemState {
  const { decided, closed, note } = ended;
  if (decided !== undefined) {
    const answer: InboxAnswer = {
      kind: "option",
      option: decided,
      ...(note === undefined ? {} : { note }),
    };
    const state = answeredState(context, record, answer);
    // Sent back, it waits on the agent that asked, so apps keep listing it (`sentBack`).
    return decided === sentBackOption ? { ...state, sentBack: true } : state;
  }
  return closed === undefined ? { kind: "open" } : closedState(context, record, closed);
}

const approvalRequests: ReadonlyMap<string, AnswerRequest["name"]> = new Map([
  ["approve", "approve"],
  ["reject", "rejectApproval"],
  ["request-changes", "requestApprovalRevision"],
]);

/** The request that gives `answer` to an approval, or `undefined` for a reply or an unknown option. */
export function approvalAnswerRequest(answer: InboxAnswer): AnswerRequest | undefined {
  if (answer.kind !== "option") {
    return undefined;
  }
  const name = approvalRequests.get(answer.option);
  const body = answer.note === undefined ? {} : { decisionNote: answer.note };
  return name === undefined ? undefined : { name, body };
}
