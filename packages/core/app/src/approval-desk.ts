import { EventBus } from "./event-bus.ts";

/** An action that waits for a person's OK, as plain data any client can show. */
export interface OpenApproval {
  /** Unique on this desk. */
  id: string;
  runId: string;
  agentId: string;
  tool: string;
  /** The connector the tool comes from, when it comes from one. */
  connector?: string;
  /** The tool's arguments as JSON, for a client to show. */
  args: unknown;
  /** ISO time after which the desk answers "no" by itself. */
  expiresAt: string;
}

/** How an approval ended. `timed-out` and `withdrawn` count as "no". */
export type ApprovalOutcome = "approved" | "denied" | "timed-out" | "withdrawn";

/** The desk's events, as their payloads cross the plain-data boundary. */
export interface ApprovalEvents {
  "approval.requested": OpenApproval;
  "approval.answered": { id: string; outcome: ApprovalOutcome; by: string };
}

/** What `answer` did: took the answer, found no such approval waiting, or found it already ended. */
export type ApprovalAnswerStatus = "answered" | "unknown";

interface Waiting {
  approval: OpenApproval;
  settle: (outcome: ApprovalOutcome) => void;
}

/**
 * The approvals one host waits on, as a core service: `request` publishes
 * `approval.requested` and waits; any client answers with `answer`; `open`
 * lists what still waits, so a client that connects late can show and answer
 * it. No answer means no: the desk has no timers (the core never does), so
 * whoever runs it calls `expire` when an approval's `expiresAt` has passed.
 * The first answer wins; later ones find the approval `unknown`.
 */
export class ApprovalDesk {
  /** Every request and answer, in order. */
  readonly events: EventBus<ApprovalEvents>;
  private readonly waiting = new Map<string, Waiting>();

  /** @param onListenerError - receives a listener's error, so a faulty client never breaks an approval */
  constructor(onListenerError: (error: unknown) => void) {
    this.events = new EventBus<ApprovalEvents>(onListenerError, "approvals");
  }

  /**
   * Publishes `approval` and resolves with its outcome.
   *
   * @throws Error when an approval with the same id still waits
   */
  request(approval: OpenApproval): Promise<ApprovalOutcome> {
    if (this.waiting.has(approval.id)) {
      throw new Error(`The approval ${approval.id} already waits.`);
    }
    const outcome = new Promise<ApprovalOutcome>((settle) => {
      this.waiting.set(approval.id, { approval, settle });
    });
    this.events.emit("approval.requested", approval);
    return outcome;
  }

  /** Answers a waiting approval; `by` names the client, for the event. */
  answer(id: string, approved: boolean, by: string): ApprovalAnswerStatus {
    return this.end(id, approved ? "approved" : "denied", by);
  }

  /** Ends a waiting approval with "no" because nobody answered in time. */
  expire(id: string): ApprovalAnswerStatus {
    return this.end(id, "timed-out", "desk");
  }

  /** Ends a waiting approval with "no" because the action no longer waits (its run was cancelled). */
  withdraw(id: string): ApprovalAnswerStatus {
    return this.end(id, "withdrawn", "desk");
  }

  /** The approvals that still wait, oldest first. */
  open(): OpenApproval[] {
    return [...this.waiting.values()].map((each) => each.approval);
  }

  private end(id: string, outcome: ApprovalOutcome, by: string): ApprovalAnswerStatus {
    const found = this.waiting.get(id);
    if (found === undefined) return "unknown";
    this.waiting.delete(id);
    found.settle(outcome);
    this.events.emit("approval.answered", { id, outcome, by });
    return "answered";
  }
}
