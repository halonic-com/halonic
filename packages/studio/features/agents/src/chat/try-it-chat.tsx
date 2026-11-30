import type { SandboxStartCheck } from "@halonicjs/app";
import type { ChatComponentName } from "@halonicjs/openui-lang";
import {
  cantRunWords,
  EarlyPressLine,
  SandboxCantRunCallout,
  useEarlyPress,
  useSandboxStart,
} from "@halonicjs/studio-feature-runs/api";
import {
  type ChatAction,
  ChatComposer,
  ChatEndLine,
  ChatMessage,
  ChatStart,
  ChatToolLine,
  ChatTranscript,
} from "@halonicjs/studio-kit";
import {
  type ChatSecretHold,
  chatSecretHold,
  copyDetailsWords,
  useCopyDetails,
} from "@halonicjs/studio-shell";
import { Fragment, type ReactNode, useEffect, useId, useRef, useState } from "react";
import type { AgentHarnessId } from "../api.ts";
import type { HarnessStrip } from "../configuration/harness-strip.ts";
import { type BoxLineActions, boxProblem, makesSendWait, TryItBoxLine } from "./box-line.tsx";
import { ReplyText, type ReplyUi } from "./reply-ui.tsx";
import { type ChatTurn, type ReplyEnd, type ReplyStep, shownSteps } from "./transcript.ts";
import { toolInWords, tryItWords } from "./try-it-words.ts";
import type { ModelKeyCheck } from "./use-model-key.tsx";
import type { TryItChat } from "./use-try-it-chat.ts";

/** The props of {@link TryItChatView}. */
export interface TryItChatViewProps {
  readonly chat: TryItChat;
  /** The agent's name now. */
  readonly name: string;
  /** What the agent is for, under the empty chat's heading. */
  readonly description?: string | undefined;
  /** The agent's picture at 64px, above the empty chat's heading. */
  readonly figure?: ReactNode;
  /** The agent's harness, and the strip its check calls for, or `null` when it can run. */
  readonly harness: AgentHarnessId;
  readonly harnessStrip: HarnessStrip | null;
  /** The ways to the places the line under the box points to. */
  readonly ways: Pick<
    BoxLineActions,
    "goToKeyField" | "openHarness" | "setTheKey" | "changeBudget"
  >;
  /** Whether the agent's model is missing its key (H19); absent where the host can't tell. */
  readonly modelKey?: ModelKeyCheck | undefined;
  /** The monthly budget's sentence while this month's spend has reached it (H21). */
  readonly budgetReached?: string | undefined;
  /**
   * Checks whether the sandbox can start, for an agent whose harness is a program; where it is
   * absent, Send never waits for the sandbox (the engine still refuses such a reply).
   */
  readonly sandboxStartCheck?: SandboxStartCheck | undefined;
  /** Reads a sentence out through the shell's announcer, for the sandbox's **Check again**. */
  readonly announce?: ((text: string) => void) | undefined;
  /** The components the agent's `chatUi` lets it draw in its replies; absent when it's off. */
  readonly chatUi?: readonly ChatComponentName[] | undefined;
}

/**
 * An agent's Try it chat (flow-agents 4): the empty draft (H2), or the transcript with each reply
 * built step by step and the line it ended with, then the box. Try it is not a run in v0.1, so a
 * reply has no run line and a failure no run link (HAL-915).
 */
export function TryItChatView(props: TryItChatViewProps) {
  const { chat, name, description, figure } = props;
  const [draft, setDraft] = useState("");
  // A message that looks like it holds a key stays in the box until it changes (H29).
  const [held, setHeld] = useState<ChatSecretHold | undefined>(undefined);
  const box = useRef<HTMLTextAreaElement>(null);
  const lineId = useId();
  const noticeId = useId();
  const waitingId = useId();
  const { turns } = chat.transcript;
  // Halonic's own loop starts no program, so only Claude Code and Codex need the sandbox.
  const sandbox = useSandboxStart(props.sandboxStartCheck, props.harness !== "halonic");
  // A refusal moves focus to the Callout's first line, which is the box's line then.
  const early = useEarlyPress(sandbox, { cantRunId: lineId, announce: props.announce });
  const problem = boxProblem({
    held,
    harness: props.harness,
    strip: props.harnessStrip,
    sandboxBlocks: sandbox.blocksRun,
    budgetReached: props.budgetReached,
    missingKey: props.modelKey?.missing,
  });
  // A model without its key keeps every message, as a harness that isn't ready does (H19).
  const keyMissing = props.modelKey?.missing !== undefined;
  // A reply's controls work while Send could, and not while a press waits for the agent host: the
  // waiting message goes first (HAL-21976).
  const replyCanSend =
    !chat.engineQuiet &&
    !chat.answering &&
    !makesSendWait(problem) &&
    !keyMissing &&
    early.since === undefined;
  // Send on a model without its key asks for the key again; still missing, the line's link takes
  // focus once the answer has rendered, so Send is never dead (flow-assistant 7).
  const [focusLink, setFocusLink] = useState(0);
  useEffect(() => {
    if (focusLink === 0) return;
    document.getElementById(lineId)?.querySelector("button")?.focus();
  }, [focusLink, lineId]);
  const keyStillMissing = async () => {
    if (props.modelKey === undefined || !keyMissing) return false;
    if ((await props.modelKey.again()) === undefined) return false;
    setFocusLink((count) => count + 1);
    return true;
  };
  // Send anyway on a sandbox that can't start brings up the Callout; its first line takes focus
  // once it has rendered.
  const [focusCallout, setFocusCallout] = useState(0);
  useEffect(() => {
    if (focusCallout === 0) return;
    document.getElementById(lineId)?.focus();
  }, [focusCallout, lineId]);

  // A press that waits for the agent host takes the held line away, so a refusal shows the Callout
  // and moves focus to its first line rather than to a line that can't take it (HAL-22002).
  const press = (start: () => void) => {
    if (sandbox.starting && early.since === undefined) setHeld(undefined);
    early.press(start);
  };
  const sendNow = (message: string, { fromBox = true } = {}) => {
    // A message that couldn't start, because another turn did first, stays in the box.
    if (!chat.send(message, refused) || !fromBox) return;
    // A message that waited for the agent host leaves alone what the person wrote since.
    setDraft((current) => (current === message ? "" : current));
    setHeld(undefined);
  };
  // The engine found the workspace isn't trusted: the message goes back in the box, unless the
  // person already wrote another, and the trust gate opens; once trusted, it's sent (H16).
  const refused = (message: string) => {
    setDraft((current) => (current === "" ? message : current));
    void chat.askTrust().then((trusted) => {
      if (!trusted || !chat.send(message, refused)) return;
      setDraft((current) => (current === message ? "" : current));
    });
  };
  // Send anyway skips only the key check: a quiet engine or a workspace that isn't trusted holds
  // it as it holds Send.
  const send = async ({ keyChecked = false } = {}) => {
    if (chat.engineQuiet) return;
    const hold = keyChecked ? undefined : chatSecretHold(draft);
    if (hold !== undefined) {
      setHeld(hold);
      return;
    }
    // The sandbox can't start, so a press would start nothing: Send anyway takes the held line
    // away, and the Callout shows in its place with focus on its first line (HAL-21996).
    if (sandbox.blocksRun) {
      setHeld(undefined);
      setFocusCallout((count) => count + 1);
      return;
    }
    // Send anyway takes the held line away, so the model's line shows in its place.
    if (await keyStillMissing()) {
      setHeld(undefined);
      return;
    }
    // A workspace that isn't trusted keeps the message in the box (H16).
    if (!(await chat.mayStart())) return;
    // Pressed while the agent host starts, the message waits, then goes by itself (HAL-21951).
    const message = draft;
    press(() => sendNow(message));
  };
  // A reply's button or form sends its words as if they were typed: the key check, trust and the
  // agent host starting hold them as they hold Send, and a message that looks like it holds a key
  // waits in the box (H29), unless the person already wrote another there.
  const sendFromReply = async (message: string) => {
    if (!replyCanSend) return;
    const hold = chatSecretHold(message);
    if (hold !== undefined) {
      if (draft !== "") return;
      setDraft(message);
      setHeld(hold);
      return;
    }
    // Under a held line the sandbox that can't start brings up the Callout, as Send anyway does.
    if (sandbox.blocksRun) {
      setHeld(undefined);
      setFocusCallout((count) => count + 1);
      return;
    }
    if (await chat.mayStart()) press(() => sendNow(message, { fromBox: false }));
    // Not trusted: the words wait in an empty box, as a typed message does (H16).
    else setDraft((current) => (current === "" ? message : current));
  };
  // Only the newest reply's controls work, once it ended and while Send could and no press waits
  // for the agent host (HAL-21976); older ones show what was sent after them. While a press waits,
  // the newest reply's controls give the waiting line under the box as their reason (HAL-22012).
  const replyUi = (index: number): ReplyUi | undefined => {
    if (props.chatUi === undefined) return undefined;
    const newest = index === turns.length - 1;
    const ended = turns[index]?.end !== undefined;
    const live = newest && ended && replyCanSend;
    return {
      components: props.chatUi,
      sender: name,
      onSend: live ? (message) => void sendFromReply(message) : undefined,
      answered: turns[index + 1]?.message,
      unavailableReason: newest && early.since !== undefined ? waitingId : undefined,
      ended,
    };
  };
  const edit = (text: string) => {
    setDraft(text);
    setHeld(undefined);
  };
  // Try again puts focus in the box, as New chat does (a11y 6.2). Pressed while the agent host
  // starts, it waits as Send does; while another press waits, it starts nothing (HAL-21976).
  const tryAgain = () => {
    press(() => chat.tryAgain(refused));
    box.current?.focus();
  };
  // Send anyway takes its line away, so focus goes to the box rather than the page (C505-3).
  const sendAnyway = () => {
    box.current?.focus();
    void send({ keyChecked: true });
  };

  const sandboxBlocks = problem?.kind === "sandbox";
  const sandboxRefused = sandboxBlocks && sandbox.refused !== undefined;
  // Try again waits until the engine answers again (H13). While the sandbox can't start, it would
  // start nothing: it waits in its place with the Callout's first line as its reason (states D5),
  // and isn't offered while a line that comes before the Callout shows instead (HAL-21996).
  const lastTryAgain = (): TryAgain | undefined => {
    if (chat.engineQuiet) return undefined;
    if (!sandbox.blocksRun) return { onClick: tryAgain };
    return sandboxBlocks ? { onClick: tryAgain, unavailable: { reason: lineId } } : undefined;
  };
  // The Callout stays out of the box's status region, so its buttons aren't read with it; only its
  // first line is read, once, when it shows (C516 S-5).
  const announce = props.announce;
  useEffect(() => {
    if (sandboxRefused) announce?.(cantRunWords.cantRun(name));
  }, [sandboxRefused, announce, name]);
  const line = () => {
    if (problem === undefined || problem.kind === "sandbox") return undefined;
    return (
      <div id={lineId}>
        <TryItBoxLine problem={problem} name={name} actions={{ ...props.ways, sendAnyway }} />
      </div>
    );
  };

  // While the engine isn't answering, Send waits with the transcript's line as its reason (H12).
  // A program or a sandbox that isn't ready, or the month's budget used up, makes it wait with the
  // line under the box (H27, HAL-4291, H21).
  const sendWait = () => {
    if (chat.engineQuiet) return { reason: noticeId };
    if (makesSendWait(problem)) return { reason: lineId };
    return undefined;
  };

  return (
    <div className="flex size-full min-h-0 flex-col">
      {turns.length === 0 ? (
        <ChatStart figure={figure} heading={tryItWords.heading(name)} description={description} />
      ) : (
        <ChatTranscript
          label={tryItWords.transcript(name)}
          notice={chat.engineQuiet ? tryItWords.engineNotAnswering : undefined}
          noticeId={noticeId}
        >
          {turns.map((turn, index) => (
            // Turns are only added or taken back at the end, so their place is their key.
            <Fragment key={index}>
              <ChatMessage from="you">{turn.message}</ChatMessage>
              <Reply
                turn={turn}
                name={name}
                ui={replyUi(index)}
                openModels={props.ways.goToKeyField}
                tryAgain={index === turns.length - 1 ? lastTryAgain() : undefined}
              />
            </Fragment>
          ))}
        </ChatTranscript>
      )}
      <div className="mx-auto w-full max-w-reading px-4 pb-4">
        <ChatComposer
          label={tryItWords.boxLabel(name)}
          placeholder={tryItWords.placeholder(name)}
          value={draft}
          onChange={edit}
          onSend={() => void send()}
          onStop={chat.stop}
          answering={chat.answering}
          sendUnavailable={sendWait()}
          sendBusy={early.since !== undefined}
          textRef={box}
          line={line()}
        />
        <div id={waitingId}>
          <EarlyPressLine press={early} />
        </div>
        {/* The same Callout as Run, under the box; once the sandbox works, the box takes focus. */}
        {sandboxBlocks ? (
          <SandboxCantRunCallout
            name={name}
            start={sandbox}
            firstLineId={lineId}
            announce={announce}
            onReady={() => box.current?.focus()}
          />
        ) : null}
      </div>
    </div>
  );
}

/** The last reply's Try again: what it does, and its reason while it waits. */
type TryAgain = Pick<ChatAction, "onClick" | "unavailable">;

function Reply({
  turn,
  name,
  ui,
  openModels,
  tryAgain,
}: {
  readonly turn: ChatTurn;
  readonly name: string;
  readonly ui: ReplyUi | undefined;
  /** Opens Models, where keys are kept, for a failure because of the model's key. */
  readonly openModels: () => void;
  /** Only the last reply offers Try again: it sends its message again. */
  readonly tryAgain: TryAgain | undefined;
}) {
  return (
    <ChatMessage from="reply" heading={tryItWords.said(name)} busy={turn.end === undefined}>
      {shownSteps(turn).map((step, index) => (
        // Steps are only added at the end, so their place is their key.
        <Step key={index} step={step} ui={ui} />
      ))}
      {turn.end === undefined ? null : (
        <EndLine end={turn.end} name={name} openModels={openModels} tryAgain={tryAgain} />
      )}
    </ChatMessage>
  );
}

function Step({ step, ui }: { readonly step: ReplyStep; readonly ui: ReplyUi | undefined }) {
  if (step.kind === "text") return <ReplyText text={step.text} {...(ui && { ui })} />;
  const tool = toolInWords(step.name);
  return <ChatToolLine state={step.state}>{tryItWords.tool[step.state](tool)}</ChatToolLine>;
}

/**
 * The line a reply ends with (mc 8.3; states H13, H23, H24). Try again only when no tool ran,
 * since sending again could repeat what a tool did; after a tool, the sentence says to send a new
 * message instead. A failure because of the model's key also leads to Models, as a failed run
 * does (microcopy 15.3), and comes first: until the key is fixed, Try again fails the same way
 * (microcopy 1.6 E2). A failure Halonic can't explain offers Copy details instead of Try again,
 * since trying again won't explain it (microcopy 22 F13, C665-104). A reply that was simply
 * answered has no line.
 */
function EndLine({
  end,
  name,
  openModels,
  tryAgain,
}: {
  readonly end: ReplyEnd;
  readonly name: string;
  readonly openModels: () => void;
  readonly tryAgain: TryAgain | undefined;
}) {
  const copy = useCopyDetails();
  const details = end.kind === "failed" ? end.details : undefined;
  let again: ChatAction[] = [];
  if (details !== undefined) {
    again = [{ label: copyDetailsWords.label, onClick: () => void copy(details) }];
  } else if (tryAgain !== undefined && !("toolsRan" in end && end.toolsRan)) {
    again = [{ label: tryItWords.tryAgain, ...tryAgain }];
  }
  const fixKey: ChatAction[] =
    end.kind === "failed" && end.needsKey === true
      ? [{ label: tryItWords.openModels, onClick: openModels, look: "link" }]
      : [];
  switch (end.kind) {
    case "answered":
      return null;
    case "stopped":
      return <ChatEndLine tone="plain">{tryItWords.stoppedByYou}</ChatEndLine>;
    case "turn-limit":
      return <ChatEndLine tone="plain">{tryItWords.turnLimit(name, end.turns)}</ChatEndLine>;
    case "failed":
    case "engine-stopped":
      return (
        <ChatEndLine tone="danger" actions={[...fixKey, ...again]}>
          {tryItWords.endedBadly(name, end)}
        </ChatEndLine>
      );
  }
}
