import type {
  ApprovalKind,
  ConfirmerKeys,
  OpenApproval,
  OpenApprovals,
  ScheduledTimer,
  Scheduler,
} from "@halonicjs/ports";
import { EventBus } from "./event-bus.ts";

/**
 * How an approval ended. Only `approved` lets the action run: `busy` (another
 * approval was open) and `item_changed` (the item moved on since it was
 * asked) count as "no" like `declined`.
 */
export type ApprovalOutcome = "approved" | "declined" | "busy" | "item_changed";

/** The desk's events, as their payloads cross the plain-data boundary. */
export interface ApprovalEvents {
  "approval.requested": OpenApproval;
  "approval.answered": { id: string; outcome: ApprovalOutcome };
}

/** What a host asks; the desk adds the id and the deadline. */
export interface ApprovalRequest {
  kind: ApprovalKind;
  question: string;
  /** The SHA-256, as 64 lowercase hex, of the item and the answer. */
  digest: string;
  /** How long the person has to answer, in milliseconds. */
  waitMs: number;
  /** The item's digest as it is now, read again on a yes. */
  currentDigest: () => Promise<string>;
}

/** What `answer` did with a command: ended the approval with an outcome, or found none open by that id. */
export type AnswerApprovalStatus = ApprovalOutcome | "unknown";

/** The scheduler key the desk sets its deadlines under. */
export const approvalTimerKey = "approvals";

/** The first line of the text a confirmer signs; the version changes only with a new format. */
const signedFormat = "halonic-approval/v1";
const idPattern = /^[A-Za-z0-9_-]{1,64}$/;
const digestPattern = /^[0-9a-f]{64}$/;
const signaturePattern = /^[A-Za-z0-9_-]{1,512}$/;
const commandFields = ["answer", "digest", "host", "id", "signature"];

/**
 * The text a confirmer signs for an answer, one field per line. Every field is
 * checked for its strict format first, so none can carry a newline.
 */
export function approvalSignedText(
  host: string,
  id: string,
  digest: string,
  answer: "yes" | "no",
): string {
  return `${signedFormat}\n${host}\n${id}\n${digest}\n${answer}`;
}

/** What the desk needs from its host. */
export interface ApprovalDeskParts {
  open: OpenApprovals;
  keys: ConfirmerKeys;
  /** Holds each approval's deadline; the host forwards its timers under {@link approvalTimerKey} to `onTimer`. */
  scheduler: Scheduler;
  /** This host's id, which every signed answer names. */
  hostId: string;
  /** A fresh approval id in the {@link OpenApproval} id format. */
  newId: () => string;
  now: () => Date;
  /** Receives a listener's error, so a faulty client never breaks an approval. */
  onListenerError: (error: unknown) => void;
}

/**
 * The approvals one host waits on, as a core service (`app.approval-desk`):
 * `request` publishes `approval.requested` and waits; any client may send the
 * `answer approval` command, but only an answer signed by a registered
 * confirmer for this host, this approval and its digest can say yes. Anything
 * else, no answer in time and a restart included, ends it as declined. One
 * approval is open at a time; a second request is `busy`.
 */
export class ApprovalDesk {
  /** Every request and answer, in order. */
  readonly events: EventBus<ApprovalEvents>;
  private readonly waiting = new Map<
    string,
    Pick<ApprovalRequest, "currentDigest"> & { settle: (outcome: ApprovalOutcome) => void }
  >();

  private readonly parts: ApprovalDeskParts;

  constructor(parts: ApprovalDeskParts) {
    this.parts = parts;
    this.events = new EventBus<ApprovalEvents>(parts.onListenerError, "approvals");
  }

  /** Declines every approval left open by an earlier start: nobody waits for it any more. */
  async start(): Promise<void> {
    for (const left of await this.parts.open.list()) {
      await this.end(left.id, "declined");
    }
  }

  /** Publishes the request and resolves with its outcome, `busy` at once when another approval is open. */
  async request(request: ApprovalRequest): Promise<ApprovalOutcome> {
    if ((await this.parts.open.list()).length > 0) return "busy";
    const approval: OpenApproval = {
      id: this.parts.newId(),
      kind: request.kind,
      question: request.question,
      digest: request.digest,
      expiresAt: new Date(this.parts.now().getTime() + request.waitMs).toISOString(),
    };
    await this.parts.open.put(approval);
    await this.parts.scheduler.schedule(approvalTimerKey, approval.id, approval.expiresAt);
    const outcome = new Promise<ApprovalOutcome>((settle) => {
      this.waiting.set(approval.id, { currentDigest: request.currentDigest, settle });
    });
    this.events.emit("approval.requested", approval);
    return outcome;
  }

  /** The approvals that still wait, so a client that connects late can show and answer them. */
  list(): Promise<OpenApproval[]> {
    return this.parts.open.list();
  }

  /**
   * The `answer approval` command, `{ id, digest, answer, host, signature }`.
   * A command whose id names no open approval is `unknown`; any other fault
   * declines that approval.
   */
  async answer(command: unknown): Promise<AnswerApprovalStatus> {
    const id = commandId(command);
    const approval = id === undefined ? undefined : await this.parts.open.get(id);
    if (approval === undefined) return "unknown";
    const answer = await this.signedAnswer(command, approval);
    if (answer !== "yes") return this.end(approval.id, "declined");
    const current = await this.waiting.get(approval.id)?.currentDigest();
    return this.end(approval.id, current === approval.digest ? "approved" : "item_changed");
  }

  /** A deadline from the scheduler: the approval, if still open, ends as declined. */
  async onTimer(timer: ScheduledTimer): Promise<void> {
    if (timer.key !== approvalTimerKey) return;
    if ((await this.parts.open.get(timer.timerId)) === undefined) return;
    await this.end(timer.timerId, "declined");
  }

  /** The command's answer when it is well formed and signed for this approval, else `undefined`. */
  private async signedAnswer(
    command: unknown,
    approval: OpenApproval,
  ): Promise<"yes" | "no" | undefined> {
    if (!isWellFormed(command)) return undefined;
    if (command.host !== this.parts.hostId || command.digest !== approval.digest) return undefined;
    if (this.parts.now().getTime() >= Date.parse(approval.expiresAt)) return undefined;
    const text = approvalSignedText(command.host, command.id, command.digest, command.answer);
    return (await this.parts.keys.verify(text, command.signature)) ? command.answer : undefined;
  }

  private async end(id: string, outcome: ApprovalOutcome): Promise<ApprovalOutcome> {
    await this.parts.open.remove(id);
    await this.parts.scheduler.cancel(approvalTimerKey, id);
    const waiter = this.waiting.get(id);
    this.waiting.delete(id);
    waiter?.settle(outcome);
    this.events.emit("approval.answered", { id, outcome });
    return outcome;
  }
}

interface AnswerCommand {
  id: string;
  digest: string;
  answer: "yes" | "no";
  host: string;
  signature: string;
}

function commandId(command: unknown): string | undefined {
  if (typeof command !== "object" || command === null) return undefined;
  const id: unknown = (command as { id?: unknown }).id;
  return typeof id === "string" && idPattern.test(id) ? id : undefined;
}

/** Exactly the command's five fields, each in its strict format. */
function isWellFormed(command: unknown): command is AnswerCommand {
  if (typeof command !== "object" || command === null) return false;
  const fields = command as Partial<Record<keyof AnswerCommand, unknown>>;
  if (Object.keys(command).sort().join(",") !== commandFields.join(",")) return false;
  return (
    matches(fields.id, idPattern) &&
    matches(fields.host, idPattern) &&
    matches(fields.digest, digestPattern) &&
    matches(fields.signature, signaturePattern) &&
    (fields.answer === "yes" || fields.answer === "no")
  );
}

function matches(value: unknown, pattern: RegExp): boolean {
  return typeof value === "string" && pattern.test(value);
}
