import type {
  InboxItem as AgentItem,
  AnswerResult,
  AttachmentRead,
  InboxAnswer,
  InboxQuestionsAnswer,
  MessagingAgent,
  MessagingAuthor,
  MessagingId,
  MessagingSource,
  WorkItem,
} from "@halonicjs/ports";
import {
  Button,
  ExternalLink,
  Field,
  QuestionForm,
  TextArea,
  waitingSince,
} from "@halonicjs/studio-kit";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import {
  agentItemBody,
  agentItemPageLink,
  agentItemTitle,
  answeredLine,
  answerText,
  askerLine,
  sourceDownLine,
  workLine,
} from "../agent/agent-item-text.ts";
import { AgentAttachments } from "./agent-attachments.tsx";
import { AgentMarkdown } from "./agent-markdown.tsx";
import { useApprovalKey } from "./approval-key-context.tsx";
import { CannotRunReasons, DeclineButton } from "./cannot-run.tsx";
import {
  agentCardFootClasses,
  CardHeader,
  cardBodyClasses,
  cardClasses,
  FailedLine,
  failedText,
  failureDetailOf,
  type ManualAnswer,
  useEveryMinute,
} from "./card-parts.tsx";
import { endedElsewhere } from "./ended-line.tsx";
import { OptionButtons } from "./option-buttons.tsx";
import { ReasonLine } from "./reason-line.tsx";
import { unconfirmedApprovalLine } from "./unconfirmed-approval.ts";

/** Props for {@link AgentItemCard}. */
export interface AgentItemCardProps {
  /** The item as last read, so it turns answered when another client answers it. */
  readonly item: AgentItem;
  readonly source: MessagingSource | undefined;
  /** The work it came from, when the source names one and has it. */
  readonly work?: WorkItem | undefined;
  /** The sources' agents, so the card says who asks with their title; without them, the name alone. */
  readonly agents?: readonly MessagingAgent[] | undefined;
  readonly now: () => Date;
  readonly answer: (answer: InboxAnswer) => Promise<AnswerResult>;
  /** Reads one of its files through the engine, only when the person asks to see it. */
  readonly readAttachment: (attachment: MessagingId) => Promise<AttachmentRead>;
  /** Whether its title takes the focus when it opens: in a bundle, only the first card's does. */
  readonly focusOnOpen?: boolean;
  /**
   * Called when its line says how it ended elsewhere and takes the focus, so a screen reader
   * already read it out and the page doesn't say it again.
   */
  readonly onEndedRead?: (() => void) | undefined;
  /**
   * For an action item whose request Halonic can't read: why, one reason each. The card then says
   * so and offers only **Decline** (`inbox.agent-action-items`).
   */
  readonly cannotRun?: readonly string[];
}

/**
 * Whether the item is an action request: one reviewed stepper, or a stored stepper request the
 * stepper couldn't read. A stored server-session request keeps its own answers
 * (`inbox.run-with-claude`).
 */
function asksForAStepper(item: AgentItem, cannotRun: readonly string[] | undefined): boolean {
  return item.action !== undefined || cannotRun !== undefined;
}

/** How an action request ends when the user declines it: it never ran, so no step is listed. */
const declined: InboxAnswer = { kind: "action-result", outcome: "declined", steps: [] };

/**
 * The failure line when the source refuses the answer as `bad-answer` (`inbox.answer-refused`):
 * the same answer is refused the same way every time, so it says where to answer instead of
 * offering **Try again**.
 */
const badAnswerLine: ManualAnswer = {
  message: `${failedText} Your answer doesn't fit this card, so answer it in Paperclip.`,
  command: undefined,
};

/** Where this card's own answer is. */
type Sent =
  | { readonly kind: "idle" }
  | { readonly kind: "sending"; readonly answer: InboxAnswer }
  | { readonly kind: "failed"; readonly answer: InboxAnswer; readonly error?: unknown }
  | { readonly kind: "refused-again"; readonly line: ManualAnswer }
  | { readonly kind: "answered"; readonly answer: InboxAnswer; readonly answeredAt: string }
  | { readonly kind: "elsewhere"; readonly by: MessagingAuthor; readonly answeredAt: string };

/**
 * An agent's card or question (`inbox.agent-inbox-items`): its title, its source and since when it
 * waits, the question as safe Markdown, and one button per option, with a field for an option that
 * takes a note (`inbox.option-note`), a form of its questions when it asks several
 * (`inbox.question-cards`), or a reply field when it has none. Once answered here, a line says how,
 * and the buttons stay, off (render 5f); once it ended elsewhere, its bar is the final state and
 * the buttons go (`inbox.final-state-open`). It names the work it came
 * from, whatever made it (`inbox.every-waiting-item`), and
 * lists its files, showing a picture only once asked (`inbox.agent-item-media`). While its source
 * is offline or signed out the buttons are off and say why; nothing is kept to send later.
 */
export function AgentItemCard({
  item,
  source,
  work,
  agents = [],
  now,
  answer,
  readAttachment,
  focusOnOpen = true,
  cannotRun,
  onEndedRead,
}: AgentItemCardProps) {
  useEveryMinute();
  const titleId = useId();
  const reasonId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusOnOpen) heading.current?.focus({ preventScroll: true });
  }, [focusOnOpen]);
  const [sent, setSent] = useState<Sent>({ kind: "idle" });
  const approvalKey = useApprovalKey();
  const send = async (chosen: InboxAnswer) => {
    setSent({ kind: "sending", answer: chosen });
    try {
      const result = await answer(chosen);
      setSent(sentAfter(result, chosen));
    } catch (error) {
      // The line below says it failed, with the failure's own reason, and Try again sends the same
      // answer, unless that would be refused the same way.
      const line = unconfirmedApprovalLine(error, approvalKey);
      setSent(
        line === null ? { kind: "failed", answer: chosen, error } : { kind: "refused-again", line },
      );
    }
  };

  const ended = endedElsewhere(item, sent.kind === "answered");
  const decided = ended === undefined ? decidedLine(item, sent) : null;
  // A card answered only in its source sends nothing, so its source being down changes nothing on it.
  const takesAnswer = decided === null && ended === undefined && item.answerElsewhere === undefined;
  const down = takesAnswer ? sourceDownLine(source, now()) : null;
  const reason = ended ?? decided ?? down;
  const unavailable = reason === null ? undefined : { reason: reasonId };
  const busy = (chosen: InboxAnswer) => sent.kind === "sending" && sameChoice(sent.answer, chosen);
  const since = item.state.kind === "open" ? waitingSince(new Date(item.createdAt), now()) : null;
  const label = source?.label;
  const stepper = asksForAStepper(item, cannotRun);
  // Why Halonic can't run it, while it's open; both parts below show nothing without reasons.
  const reasons = stepper && ended === undefined ? (cannotRun ?? []) : [];

  const head = (
    <>
      <Asker from={item.from} agents={agents}>
        <CardHeader
          titleId={titleId}
          title={agentItemTitle(item)}
          heading={heading}
          since={[label, since].filter((part) => part != null).join(" · ")}
        />
      </Asker>
      {work === undefined ? null : <p className="text-small text-fg-muted">{workLine(work)}</p>}
      <AgentBody text={agentItemBody(item)} />
      <AgentAttachments attachments={item.attachments} read={readAttachment} />
    </>
  );
  const lines = (
    <>
      <ReasonLine
        id={reasonId}
        item={item}
        ended={ended}
        decided={decided}
        down={down}
        onEndedRead={onEndedRead}
      />
      <FailedLine {...failedLineOf(sent, send)} />
    </>
  );

  if (item.questions !== undefined && !stepper) {
    // The questions scroll with the body and the foot holds only the lines and Submit, so a
    // failure shows next to the Submit that was just pressed (`inbox.card-bar-reach`).
    return (
      <section aria-labelledby={titleId} className={cardClasses}>
        <QuestionForm
          questions={item.questions}
          answered={answeredWith(item, sent, reasonId)}
          busy={sent.kind === "sending"}
          unavailable={unavailable}
          onSubmit={(answers) => void send({ kind: "answers", answers })}
          arrange={({ questions, submit }) => (
            <>
              <div className={cardBodyClasses}>
                {head}
                {questions}
                <PageLink item={item} />
              </div>
              <div className={agentCardFootClasses}>
                {lines}
                {submit}
              </div>
            </>
          )}
        />
      </section>
    );
  }
  // The reasons Halonic can't run it scroll with the body, its page link after them, so Decline
  // stays alone in the foot (`inbox.cannot-run-reach`).
  const reasonsShown = reasons.length > 0;
  return (
    <section aria-labelledby={titleId} className={cardClasses}>
      <div className={cardBodyClasses}>
        {head}
        <CannotRunReasons reasons={reasons} />
        {reasonsShown ? <PageLink item={item} /> : null}
      </div>
      <div className={agentCardFootClasses}>
        {lines}
        <DeclineButton
          reasons={reasons}
          unavailable={unavailable}
          busy={busy(declined)}
          onDecline={() => void send(declined)}
        />
        <AnswerControls
          item={item}
          hidden={stepper || ended !== undefined || item.answerElsewhere !== undefined}
          unavailable={unavailable}
          busy={busy}
          send={(chosen) => void send(chosen)}
        />
        {reasonsShown ? null : <PageLink item={item} />}
      </div>
    </section>
  );
}

interface AnswerControlsProps {
  readonly item: AgentItem;
  /**
   * An action request, answered through the stepper or its **Decline**, an item that ended
   * elsewhere, or one answered only in its source (`inbox.answer-elsewhere`).
   */
  readonly hidden: boolean;
  readonly unavailable: { readonly reason: string } | undefined;
  readonly busy: (chosen: InboxAnswer) => boolean;
  readonly send: (chosen: InboxAnswer) => void;
}

/**
 * How the person answers an item that asks one thing: a button per option with any note fields
 * (`inbox.option-note`), else a written reply. A form of several questions is the card's own.
 */
function AnswerControls({ item, hidden, unavailable, busy, send }: AnswerControlsProps) {
  const [reply, setReply] = useState("");
  if (hidden) return null;
  if (item.options.length === 0) {
    return (
      <ReplyField
        value={reply}
        onChange={setReply}
        unavailable={unavailable}
        busy={busy({ kind: "reply", text: reply })}
        onSend={() => send({ kind: "reply", text: reply })}
      />
    );
  }
  return (
    <OptionButtons options={item.options} unavailable={unavailable} busy={busy} onAnswer={send} />
  );
}

/**
 * The item's page in its source, when the source gives one (`inbox.agent-card-web-link`): "Open in
 * Paperclip", or "Answer in Paperclip" for an item answered only there (`inbox.answer-elsewhere`).
 */
function PageLink({ item }: { readonly item: AgentItem }) {
  const link = agentItemPageLink(item);
  if (link === undefined) return null;
  return (
    <p className="text-small">
      {link.href === undefined ? (
        link.label
      ) : (
        <ExternalLink href={link.href}>{link.label}</ExternalLink>
      )}
    </p>
  );
}

/** The question under its title, as safe Markdown; nothing when the title says it all. */
function AgentBody({ text }: { readonly text: string }) {
  return text === "" ? null : <AgentMarkdown text={text} />;
}

/**
 * Who asks, over the title. Their 40px picture is in the header over the card, as the Messenger's
 * chat header has it (HAL-19192, `inbox.header-avatar`). An item you wrote yourself has the title
 * alone.
 */
function Asker({
  from,
  agents,
  children,
}: {
  readonly from: MessagingAuthor;
  readonly agents: readonly MessagingAgent[];
  readonly children: ReactNode;
}) {
  if (from.kind === "me") return <>{children}</>;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p className="text-small text-fg-muted">{askerLine(from, agents)}</p>
      {children}
    </div>
  );
}

/**
 * Whether two answers are the same choice: an option is the same option whatever its note says, so
 * its button stays busy while the note is edited during the send.
 */
function sameChoice(sending: InboxAnswer, chosen: InboxAnswer): boolean {
  if (sending.kind === "option" && chosen.kind === "option") {
    return sending.option === chosen.option;
  }
  return JSON.stringify(sending) === JSON.stringify(chosen);
}

/**
 * The failure line for where the answer is: **Try again** sends the same answer, except for an
 * answer that would be refused the same way, whose line says what to do instead.
 */
function failedLineOf(sent: Sent, send: (chosen: InboxAnswer) => Promise<void>) {
  return {
    onRetry: sent.kind === "failed" ? () => void send(sent.answer) : null,
    detail: sent.kind === "failed" ? failureDetailOf(sent.error) : null,
    manual: sent.kind === "refused-again" ? sent.line : null,
  };
}

function sentAfter(result: AnswerResult, chosen: InboxAnswer): Sent {
  switch (result.outcome) {
    case "answered":
      return { kind: "answered", answer: chosen, answeredAt: result.answeredAt };
    case "already-answered":
      return { kind: "elsewhere", by: result.by, answeredAt: result.answeredAt };
    case "closed":
      // The card closed unanswered before this answer arrived: its own state says so once it
      // is read again, as an answer elsewhere does (HAL-19496).
      return { kind: "idle" };
    case "refused":
      // Offline or signed out, the source's own line says so once it is read again. Any other
      // refusal is a failure the card shows, never a silent reset (HAL-19350). An answer that
      // doesn't fit would be refused again, so it gets no Try again (HAL-19374).
      if (result.reason === "offline" || result.reason === "signed-out") return { kind: "idle" };
      return result.reason === "bad-answer"
        ? { kind: "refused-again", line: badAnswerLine }
        : { kind: "failed", answer: chosen };
  }
}

/**
 * What a card that asks several questions was answered with, by this card or as the source last
 * said. `reason` is the card's own answered line, which then stands in for the form's (render 5f).
 */
function answeredWith(
  item: AgentItem,
  sent: Sent,
  reason: string,
):
  | {
      readonly answers: InboxQuestionsAnswer["answers"];
      readonly at: Date;
      readonly reason: string;
    }
  | undefined {
  if (sent.kind === "answered" && sent.answer.kind === "answers") {
    return { answers: sent.answer.answers, at: new Date(sent.answeredAt), reason };
  }
  if (item.state.kind === "answered" && item.state.answer.kind === "answers") {
    return { answers: item.state.answer.answers, at: new Date(item.state.answeredAt), reason };
  }
  return undefined;
}

/**
 * The line once the item is answered by this card, else as the refusal said until the item is read
 * again; an item the source says ended shows its final state instead (`EndedLine`).
 */
function decidedLine(item: AgentItem, sent: Sent): string | null {
  if (sent.kind === "answered") {
    return answeredLine(true, { kind: "me" }, sent.answeredAt, answerText(item, sent.answer));
  }
  return sent.kind === "elsewhere"
    ? answeredLine(false, sent.by, sent.answeredAt, undefined)
    : null;
}

interface ReplyFieldProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly unavailable: { readonly reason: string } | undefined;
  readonly busy: boolean;
  readonly onSend: () => void;
}

/** Why **Send answer** is off while the field is empty (a11y IN2, HAL-18073). */
export const emptyAnswerHint = "Write an answer to send it.";

/** A question with no options takes a written answer. */
function ReplyField({ value, onChange, unavailable, busy, onSend }: ReplyFieldProps) {
  const hintId = useId();
  const empty = value.trim() === "";
  return (
    <div className="flex flex-col gap-2">
      <Field label="Your answer">
        <TextArea value={value} minRows={3} onChange={(event) => onChange(event.target.value)} />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="primary"
          unavailable={unavailable ?? (empty ? { reason: hintId } : undefined)}
          busy={busy}
          onClick={onSend}
        >
          Send answer
        </Button>
        {unavailable === undefined && empty ? (
          <p id={hintId} className="text-small text-fg-muted">
            {emptyAnswerHint}
          </p>
        ) : null}
      </div>
    </div>
  );
}
