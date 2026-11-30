// Trusting a folder or an agent's instructions without Studio's dialog
// (HAL-22308): the app's own rules (`halonic-app-rules`, the code the shell
// runs natively) say whether the grant saves at once, asks first or is
// refused, and a question waits on the approval desk, so a signed yes from
// the person's confirmer is the only way the record gets written.

import { createHash } from "node:crypto";
import { type AppRuleAnswer, callAppRule } from "@halonicjs/adapter-app-rules";
import type { ApprovalDesk, ApprovalOutcome } from "@halonicjs/app";
import type {
  ApprovalKind,
  InstructionTrustRecord,
  InstructionTrustStore,
  TrustRecord,
  TrustStore,
} from "@halonicjs/ports";
import { canonicalJson } from "@halonicjs/std";

/** Where a folder is, as the app's rules take it: apart from the profile, in it, or holding it. */
export type TrustFolderPlace = "apart" | "inProfile" | { holdsProfile: string };

/** A folder trust grant: the record to save, its canonical folder and where that is. */
export interface FolderTrustGrant {
  readonly record: TrustRecord;
  readonly folder: string;
  readonly place: TrustFolderPlace;
}

/** How a grant ended: saved, refused by the rules, or not approved on the desk. */
export type TrustGrantOutcome =
  | { readonly kind: "saved" }
  | { readonly kind: "refused"; readonly refusal: string; readonly message: string }
  | { readonly kind: "not_approved"; readonly outcome: Exclude<ApprovalOutcome, "approved"> };

/** What the gate writes to and asks. */
export interface TrustDeskGateOptions {
  readonly desk: Pick<ApprovalDesk, "request">;
  /** How long the person has to answer on the desk. */
  readonly waitMs: number;
  readonly trustStore: Pick<TrustStore, "grant">;
  readonly instructionTrust: Pick<InstructionTrustStore, "get" | "save">;
  /** Writes one line for the host's log, such as why a trust record couldn't be read. */
  readonly log: (text: string) => void;
  /** The app's rules; the WebAssembly build unless a test swaps it. */
  readonly askRules?: (rule: string, args: Readonly<Record<string, unknown>>) => AppRuleAnswer;
}

/**
 * Saves folder and instruction trust only as the app's rules allow
 * (`agent-host.trust-desk-gate`). When a rule asks the person, the gate
 * publishes the question on the desk and saves only when the desk ends it as
 * `approved`; a no, a timeout or another open approval saves nothing.
 */
export class TrustDeskGate {
  readonly #options: TrustDeskGateOptions;

  constructor(options: TrustDeskGateOptions) {
    this.#options = options;
  }

  /** Trusts a folder. The host never counts a folder as picked. */
  grantFolder(grant: FolderTrustGrant): Promise<TrustGrantOutcome> {
    // Only the shell's own folder dialog counts as picked, and no request
    // reaching the host comes from it, so the request's word is never copied.
    const folder = {
      location: grant.record.location,
      folder: grant.folder,
      place: grant.place,
      picked: false,
    };
    return this.#decide("folder-trust", { folder }, grant.record, () =>
      this.#options.trustStore.grant(grant.record),
    );
  }

  /** Trusts an agent's instructions, which the rules always ask about. */
  async grantInstructions(record: InstructionTrustRecord): Promise<TrustGrantOutcome> {
    const before = await this.#trustedBefore(record);
    return this.#decide("instruction-trust", { instructions: { record, before } }, record, () =>
      this.#options.instructionTrust.save(record),
    );
  }

  async #decide(
    kind: ApprovalKind,
    grant: Record<string, unknown>,
    record: unknown,
    save: () => Promise<void>,
  ): Promise<TrustGrantOutcome> {
    const ask = this.#options.askRules ?? callAppRule;
    const answer = ask("grant_decision", { grant });
    if ("refused" in answer) {
      return { kind: "refused", refusal: answer.refused.kind, message: answer.refused.message };
    }
    if (answer.ok !== "save") {
      const outcome = await this.#askDesk(kind, questionOf(answer.ok), record);
      if (outcome !== "approved") return { kind: "not_approved", outcome };
    }
    await save();
    return { kind: "saved" };
  }

  #askDesk(kind: ApprovalKind, question: string, record: unknown): Promise<ApprovalOutcome> {
    const digest = createHash("sha256").update(canonicalJson({ kind, record })).digest("hex");
    return this.#options.desk.request({
      kind,
      question,
      digest,
      waitMs: this.#options.waitMs,
      // The record is the host's own copy, so a yes binds exactly what gets saved.
      currentDigest: async () => digest,
    });
  }

  /** What the person trusted for the agent before, as the rules' question names it. */
  async #trustedBefore(record: InstructionTrustRecord): Promise<unknown> {
    try {
      const trusted = await this.#options.instructionTrust.get({
        location: record.location,
        agent: record.agent,
      });
      return trusted === null ? "never" : { pin: trusted.pin };
    } catch (error) {
      // An unreadable record is a fact the question tells the person about;
      // the cause goes to the log so the broken file can be found.
      const cause = error instanceof Error ? error.message : String(error);
      this.#options.log(
        `halonic: couldn't read the instruction trust for ${record.agent} in ${record.location}: ${cause}\n`,
      );
      return "unreadable";
    }
  }
}

/** The rules' question from `{ ask }`; any other answer means the module and the host disagree. */
function questionOf(decision: unknown): string {
  if (typeof decision === "object" && decision !== null && "ask" in decision) {
    const question = (decision as { ask: unknown }).ask;
    if (typeof question === "string") return question;
  }
  throw new Error("app-rules answered grant_decision with neither save nor a question");
}
