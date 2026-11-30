import type { PairedPhone, PairingEvent, PairingSession, RemoteControl } from "@halonicjs/ports";
import { followStream } from "../remote-state.ts";

/** A code to show: waiting for a phone to scan or type it. */
export type CodeEvent = Extract<PairingEvent, { readonly type: "code" }>;
/** A phone used the code: its check code waits for Allow. */
export type CheckEvent = Extract<PairingEvent, { readonly type: "check" }>;
/** The code stopped working, and the pairing waits for New code, or it ended without a phone. */
export type EndedEvent = Extract<PairingEvent, { readonly type: "code-ended" | "ended" }>;

/** What the Pair a phone dialog shows, one step at a time. */
export type PairingView =
  | { readonly stage: "starting" }
  /** `refused` after Don't allow: the new code comes with the reason it is new. */
  | { readonly stage: "code"; readonly code: CodeEvent; readonly refused: boolean }
  | { readonly stage: "check"; readonly check: CheckEvent }
  | { readonly stage: "paired"; readonly phone: PairedPhone }
  /** `lastCode`: the code that showed before it stopped working, if one did. */
  | { readonly stage: "ended"; readonly ended: EndedEvent; readonly lastCode?: CodeEvent }
  /** The host couldn't open a pairing at all. */
  | { readonly stage: "failed" };

/**
 * The step a pairing event leads to; `refused` when the code follows a Don't allow, and
 * `lastCode` the code that showed before, for an ending.
 */
export function viewOf(event: PairingEvent, refused = false, lastCode?: CodeEvent): PairingView {
  switch (event.type) {
    case "code":
      return { stage: "code", code: event, refused };
    case "check":
      return { stage: "check", check: event };
    case "paired":
      return { stage: "paired", phone: event.phone };
    case "code-ended":
    case "ended":
      return lastCode === undefined
        ? { stage: "ended", ended: event }
        : { stage: "ended", ended: event, lastCode };
  }
}

/**
 * What the dialog does with a pairing event: show a step, nothing for a pairing the person ended
 * (`closed`), or `refused` for Don't allow, which the design follows with a new code at once.
 */
function stepOf(
  event: PairingEvent,
  refused: boolean,
  lastCode: CodeEvent | undefined,
): PairingView | "refused" | undefined {
  if (event.type === "ended" && event.reason === "closed") return undefined;
  if (event.type === "code-ended" && event.reason === "denied") return "refused";
  return viewOf(event, refused, lastCode);
}

/**
 * One Pair a phone dialog's pairing on `remote`, step by step, as plain data: `start` opens it
 * and `close` ends it, so a dialog that goes away never leaves a code working (decision 10). A
 * pairing the person ended themselves (`closed`) shows nothing more. New code asks the open
 * pairing for a new code, so remote stays on (HAL-14060); only a pairing that has ended, or never
 * opened, is started again. `subscribe` tells a screen each new {@link PairingFlow.view}.
 */
export class PairingFlow {
  private shown: PairingView = { stage: "starting" };
  private readonly listeners = new Set<() => void>();
  // The open pairing, until it ends; a code that stops working leaves it open.
  private session: PairingSession | undefined;
  // Each start bumps it; a session that opens after a newer start, or after the end, is closed.
  private generation = 0;
  private stopFollowing: () => void = () => undefined;
  // Set by Don't allow: the next code comes with the reason it is new.
  private refused = false;
  // The code that showed last, which an ending keeps on screen, faded (C529-2).
  private lastCode: CodeEvent | undefined;
  private readonly remote: RemoteControl;

  constructor(remote: RemoteControl) {
    this.remote = remote;
  }

  /** The step to show now. */
  get view(): PairingView {
    return this.shown;
  }

  /** Calls `listener` after each new step; the function it gives back stops that. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Opens a pairing and follows it. */
  start(): void {
    const mine = ++this.generation;
    this.setView({ stage: "starting" });
    this.lastCode = undefined;
    this.remote.startPairing().then(
      (opened) => {
        if (mine !== this.generation) {
          void opened.close();
          return;
        }
        this.session = opened;
        this.stopFollowing = followStream(opened.events(), (event) =>
          this.take(event, opened, mine),
        );
      },
      () => {
        if (mine === this.generation) this.setView({ stage: "failed" });
      },
    );
  }

  /** Ends this code and makes a new one. */
  readonly newCode = async (): Promise<void> => {
    const open = this.session;
    this.refused = false;
    if (open === undefined) {
      await this.close();
      this.start();
      return;
    }
    // A pairing that ended meanwhile can't give a code; a new pairing can.
    await open.newCode().catch(async () => {
      await this.close();
      this.start();
    });
  };

  /** Pairs the phone on Check the code; rejects when the host does. */
  readonly allow = (): Promise<void> => this.session?.allow() ?? Promise.resolve();

  /** Refuses the phone on Check the code; rejects when the host does. */
  readonly deny = (): Promise<void> => this.session?.deny() ?? Promise.resolve();

  /** Ends the pairing, as closing the dialog does. */
  readonly close = async (): Promise<void> => {
    this.generation++;
    this.stopFollowing();
    this.refused = false;
    const open = this.session;
    this.session = undefined;
    await open?.close();
  };

  private take(event: PairingEvent, opened: PairingSession, mine: number): void {
    if (event.type === "paired" || event.type === "ended") this.session = undefined;
    const step = stepOf(event, this.refused, this.lastCode);
    if (step === "refused") {
      this.refused = true;
      opened.newCode().catch(() => {
        if (mine === this.generation) this.setView({ stage: "failed" });
      });
    } else if (step !== undefined) {
      this.refused = false;
      if (step.stage === "code") this.lastCode = step.code;
      this.setView(step);
    }
  }

  private setView(view: PairingView): void {
    this.shown = view;
    for (const listener of [...this.listeners]) listener();
  }
}
