import { errorKindOf } from "@halonicjs/std";
import type { ToastStore } from "@halonicjs/studio-kit";
import { isUntrustedRefusal } from "@halonicjs/studio-shell";
import type { AgentRef, AgentsHost } from "../api.ts";
import { loadTryIt, newTryItId, saveTryIt } from "./saved-try-it.ts";
import {
  emptyTranscript,
  endTurn,
  type ReplyEnd,
  startTurn,
  type Transcript,
  toolsRanInLastTurn,
  withMessage,
  withoutLastTurn,
  withText,
  withToolCall,
} from "./transcript.ts";
import { type Announce, announceEnd, failureOf, replyEndOf } from "./try-it-ends.ts";
import { tryItWords } from "./try-it-words.ts";

/** How often the chat asks whether the engine answers again while it doesn't (K1). */
export const ASK_ENGINE_EVERY_MS = 5_000;

/** What one Try it chat shows. */
export interface TryItState {
  readonly transcript: Transcript;
  /** A reply is being written. */
  readonly answering: boolean;
  /** The engine stopped answering while the chat was open (H12). */
  readonly engineQuiet: boolean;
}

/** What {@link TryItSession} needs. */
export interface TryItSessionOptions {
  readonly host: AgentsHost;
  readonly agent: AgentRef;
  /** The agent's name now and the shell's announcer, read when a reply ends. */
  readonly said: () => { readonly name: string; readonly announce: Announce };
  /** Where the "isn't trusted yet" toast goes, if anywhere. */
  readonly toasts: () => ToastStore | null;
  /** Draws streamed text once a frame; the screen's `requestAnimationFrame` when left out. */
  readonly frames?: FrameScheduler;
}

/**
 * Runs a callback before the next frame is drawn, and cancels one that hasn't run. A renderer
 * with no screen frames, or a headless test, passes its own.
 */
export interface FrameScheduler {
  request(callback: () => void): number;
  cancel(handle: number): void;
}

/** The screen's frames, as the browser and the desktop window draw them. */
const screenFrames: FrameScheduler = {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (handle) => cancelAnimationFrame(handle),
};

/**
 * One Try it chat on the agents host (flow-agents 4.4), with no renderer: what it shows is
 * {@link getState}, and {@link subscribe} says when that changed. Each message is answered with the
 * agent as it's saved, outside any run (v0.1); the reply builds step by step from what the host's
 * listener hears, its text drawn at most once a frame. A reply that ends is announced once, and a
 * failure assertively; nothing is announced while it streams in (a11y A6).
 *
 * Where the host keeps the workspace's chats ({@link AgentsHost.savedChats}), the chat is saved at
 * the end of each turn and {@link start} brings back the agent's most recent one, unless the
 * person already sent something. A chat that can't be read or saved costs only its history, so the
 * failure is logged and the chat goes on. {@link close} stops a reply without a word: the person
 * didn't press Stop, and there's no chat left to read.
 */
export class TryItSession {
  // `current` is what the next request reads at once; `state` is what is shown.
  private current: Transcript = emptyTranscript;
  private state: TryItState = { transcript: emptyTranscript, answering: false, engineQuiet: false };
  private readonly listeners = new Set<() => void>();
  private running: AbortController | undefined;
  private frame: number | undefined;
  private open = false;
  private stopAsking: (() => void) | undefined;
  private chatId: string | undefined;
  private saving: Promise<void> = Promise.resolve();
  private readonly options: TryItSessionOptions;
  private readonly frames: FrameScheduler;

  /** Makes the chat; nothing happens until {@link start}. */
  constructor(options: TryItSessionOptions) {
    this.options = options;
    this.frames = options.frames ?? screenFrames;
  }

  /** What the chat shows now; the same object until it changes. */
  readonly getState = (): TryItState => this.state;

  /** Calls `listener` after every change; returns the way to stop. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Opens the chat and brings back the saved one, where there is one. */
  start(): void {
    this.open = true;
    const place = this.options.host.savedChats;
    if (place === undefined) return;
    const { hubId, id } = this.options.agent;
    loadTryIt(place, { hubId, id }).then(
      (found) => {
        if (!this.open || found === undefined || this.current.turns.length > 0) return;
        this.chatId = found.id;
        this.update(() => found.transcript);
      },
      (error: unknown) => console.error("Reading the saved Try it chat", error),
    );
  }

  /** Closes the chat: stops the reply, the frame and the engine asks. */
  close(): void {
    this.open = false;
    this.running?.abort();
    if (this.frame !== undefined) this.frames.cancel(this.frame);
    this.frame = undefined;
    this.stopAsking?.();
    this.stopAsking = undefined;
  }

  /** See {@link TryItChat.send}. */
  readonly send = (message: string, refused?: (message: string) => void): boolean => {
    if (this.running !== undefined) return false;
    const stopper = new AbortController();
    this.running = stopper;
    this.setState({ answering: true });
    this.update((transcript) => startTurn(transcript, message));
    this.options.host
      .answer(this.options.agent, {
        messages: this.current.conversation,
        signal: stopper.signal,
        listener: {
          onText: (text) => this.update((transcript) => withText(transcript, text), true),
          onToolCall: (call) => this.update((transcript) => withToolCall(transcript, call)),
          onMessage: (added) => this.update((transcript) => withMessage(transcript, added)),
        },
      })
      .then((answer) => this.finish(replyEndOf(answer.end)))
      .catch((error: unknown) => this.failed(error, message, refused));
    return true;
  };

  /** See {@link TryItChat.askTrust}. */
  readonly askTrust = async (): Promise<boolean> => {
    const { host } = this.options;
    if (host.askTrust !== undefined && (await host.askTrust()) === "trusted") return true;
    // Review opens the same trust check again; once trusted, the message in the box is the
    // person's to send. With no check to open, the toast only says why.
    const review = host.askTrust;
    this.options.toasts()?.show({
      tone: "warning",
      title: tryItWords.notTrusted(host.workspaceName?.()),
      ...(review !== undefined && {
        action: { label: tryItWords.review, onClick: () => void review() },
      }),
    });
    return false;
  };

  /** See {@link TryItChat.mayStart}. */
  readonly mayStart = async (): Promise<boolean> => {
    const { host } = this.options;
    return host.mayStart === undefined || host.mayStart() || this.askTrust();
  };

  /** See {@link TryItChat.stop}. */
  readonly stop = (): void => this.running?.abort();

  /** See {@link TryItChat.tryAgain}. */
  readonly tryAgain = (refused?: (message: string) => void): void => {
    if (this.running !== undefined || this.state.engineQuiet) return;
    const { transcript, message } = withoutLastTurn(this.current);
    if (message === undefined) return;
    this.update(() => transcript);
    this.send(message, refused);
  };

  private finish(end: ReplyEnd): void {
    this.running = undefined;
    if (!this.open) return;
    this.update((transcript) => endTurn(transcript, end));
    this.setState({ answering: false });
    this.save();
    const { name, announce } = this.options.said();
    announceEnd(end, name, announce);
  }

  private failed(error: unknown, message: string, refused?: (message: string) => void): void {
    if (isUntrustedRefusal(error)) {
      this.running = undefined;
      if (!this.open) return;
      this.update((transcript) => withoutLastTurn(transcript).transcript);
      this.setState({ answering: false });
      refused?.(message);
      return;
    }
    if (errorKindOf(error) === "unavailable") this.engineLost();
    this.finish(failureOf(error, toolsRanInLastTurn(this.current), this.options.said().name));
  }

  /**
   * Marks the engine quiet (H12, K1). While it is, the chat asks the host every 5 s and when the
   * window comes to the front; the first answer clears it.
   */
  private engineLost(): void {
    if (!this.open || this.stopAsking !== undefined) return;
    this.setState({ engineQuiet: true });
    let asking = true;
    const ask = () => {
      this.options.host.list().then(
        () => {
          if (!asking) return;
          this.stopAsking?.();
          this.stopAsking = undefined;
          this.setState({ engineQuiet: false });
        },
        // Still not answering: the line stays, and the next ask may find it back.
        () => {},
      );
    };
    const every = setInterval(ask, ASK_ENGINE_EVERY_MS);
    globalThis.addEventListener?.("focus", ask);
    this.stopAsking = () => {
      asking = false;
      clearInterval(every);
      globalThis.removeEventListener?.("focus", ask);
    };
  }

  private save(): void {
    const place = this.options.host.savedChats;
    if (place === undefined) return;
    const now = new Date();
    this.chatId ??= newTryItId(now);
    const { hubId, id } = this.options.agent;
    const chat = {
      id: this.chatId,
      agent: { hubId, id },
      conversation: this.current.conversation,
      now,
    };
    this.saving = this.saving
      .then(() => saveTryIt(place, chat))
      .catch((error: unknown) => console.error("Saving the Try it chat", error));
  }

  // Text the model writes is drawn on the next frame, with whatever else came before it.
  private update(change: (transcript: Transcript) => Transcript, nextFrame = false): void {
    this.current = change(this.current);
    if (!nextFrame) {
      this.setState({ transcript: this.current });
      return;
    }
    this.frame ??= this.frames.request(() => {
      this.frame = undefined;
      this.setState({ transcript: this.current });
    });
  }

  private setState(change: Partial<TryItState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }
}

/** One Try it chat: what it shows and what the person can do in it. */
export interface TryItChat extends TryItState {
  /**
   * Whether a message may start now (H16). In a workspace this computer doesn't trust, it opens
   * the trust gate where there is one; on Not now, or with no gate, it shows "Not started: *Acme*
   * isn't trusted yet", with **Review** to open the gate again where there is one, and answers no,
   * so the message stays in the box.
   */
  mayStart(): Promise<boolean>;
  /**
   * Opens the trust gate after the engine refused a message because the workspace isn't trusted,
   * or shows the toast where there is no gate. Answers whether the person trusted it there.
   */
  askTrust(): Promise<boolean>;
  /**
   * Sends `message` as the person's next message. When the engine refuses it because the
   * workspace isn't trusted ({@link isUntrustedRefusal}, H16), nothing was sent: the turn is taken
   * back and `refused` gets the message, so it can go back in the box. It isn't shown as a
   * failure. Any other `denied` is a failure with its own words, but a folder that isn't open is one
   * Halonic can't explain. Answers whether it started: while a reply is being written, it doesn't.
   */
  send(message: string, refused?: (message: string) => void): boolean;
  /** Stops the reply being written; it ends with "Stopped by you.". */
  stop(): void;
  /**
   * Takes back the last turn and sends its message again (H13, H22, H23: only when no tool ran,
   * and only once the engine answers).
   */
  tryAgain(refused?: (message: string) => void): void;
}
