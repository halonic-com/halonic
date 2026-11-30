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
  /**
   * A fresh approval id in the {@link OpenApproval} id format, never reused, across
   * restarts too: a signed yes names only the id, so a reused id would replay it.
   */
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

  /** Removals of ended approvals still on their way to the store; a new request waits for them. */
  private readonly ending = new Set<Promise<void>>();
  private readonly parts: ApprovalDeskParts;

  constructor(parts: ApprovalDeskParts) {
    this.parts = parts;
    this.events = new EventBus<ApprovalEvents>(parts.onListenerError, "approvals");
  }

  /** Declines every approval left open by an earlier start: nobody waits for it any more. */
  async start(): Promise<void> {
    for (const left of await this.parts.open.list()) {
      await this.parts.open.remove(left.id);
      await this.parts.scheduler.cancel(approvalTimerKey, left.id);
      this.events.emit("approval.answered", { id: left.id, outcome: "declined" });
    }
  }

  /** Publishes the request and resolves with its outcome, `busy` at once when another approval is open. */
  async request(request: ApprovalRequest): Promise<ApprovalOutcome> {
    // The slot is taken before the first await, so two requests made together can't both open.
    if (this.waiting.size > 0) return "busy";
    const approval: OpenApproval = {
      id: this.parts.newId(),
      kind: request.kind,
      question: request.question,
      digest: request.digest,
      expiresAt: new Date(this.parts.now().getTime() + request.waitMs).toISOString(),
    };
    const outcome = new Promise<ApprovalOutcome>((settle) => {
      this.waiting.set(approval.id, { currentDigest: request.currentDigest, settle });
    });
    try {
      await this.open(approval);
    } catch (error) {
      this.waiting.delete(approval.id);
      throw error;
    }
    if (this.waiting.has(approval.id)) this.events.emit("approval.requested", approval);
    return outcome;
  }

  /** Stores the approval and its deadline, or removes it again when that fails. */
  private async open(approval: OpenApproval): Promise<void> {
    // An approval that just ended is still in a slow store until its removal lands; it isn't busy.
    await Promise.allSettled(this.ending);
    // An approval left by an earlier start keeps the desk busy until `start` declines it.
    if ((await this.parts.open.list()).length > 0) {
      this.waiting.get(approval.id)?.settle("busy");
      this.waiting.delete(approval.id);
      return;
    }
    await this.parts.open.put(approval);
    try {
      await this.parts.scheduler.schedule(approvalTimerKey, approval.id, approval.expiresAt);
    } catch (error) {
      await this.parts.open.remove(approval.id);
      throw error;
    }
    // An answer that came while the deadline was being set already ended it.
    if (!this.waiting.has(approval.id))
      await this.parts.scheduler.cancel(approvalTimerKey, approval.id);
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
    const waiter = this.waiting.get(approval.id);
    if (waiter === undefined) return "unknown";
    const current = await waiter.currentDigest();
    return this.end(approval.id, current === approval.digest ? "approved" : "item_changed");
  }

  /** A deadline from the scheduler: the approval, if still open, ends as declined. */
  async onTimer(timer: ScheduledTimer): Promise<void> {
    if (timer.key !== approvalTimerKey) return;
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

  /**
   * Ends the approval once. The waiter is taken before the first await, so an
   * answer or deadline that loses the race gets `unknown` and sends no event.
   */
  private async end(id: string, outcome: ApprovalOutcome): Promise<AnswerApprovalStatus> {
    const waiter = this.waiting.get(id);
    if (waiter === undefined) return "unknown";
    this.waiting.delete(id);
    waiter.settle(outcome);
    const removal = this.removeEnded(id);
    this.ending.add(removal);
    try {
      await removal;
    } finally {
      this.ending.delete(removal);
    }
    this.events.emit("approval.answered", { id, outcome });
    return outcome;
  }

  private async removeEnded(id: string): Promise<void> {
    await this.parts.open.remove(id);
    await this.parts.scheduler.cancel(approvalTimerKey, id);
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
