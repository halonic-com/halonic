import { type RunsList, useRunEnd } from "@halonicjs/studio-feature-runs/api";
import { Button, PlusIcon, type ToastMessage, Tooltip, useToastStore } from "@halonicjs/studio-kit";
import { detailsOf, type EngineWords, useCopyDetails } from "@halonicjs/studio-shell";
import {
  type MutableRefObject,
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import type { InboxViewState } from "../inbox-view-state.ts";
import {
  BudgetUsedUp,
  type InboxRequests,
  type RequestWorkflow,
} from "../request/inbox-requests.ts";
import { type NotStarted, notStartedOf } from "../request/not-started.ts";
import { useOffered } from "../request/use-offered.ts";
import { listRows, shownMessageField } from "./open-slot.ts";
import { QuietLine } from "./quiet-line.tsx";
import { emptyDraft, RequestForm } from "./request-form.tsx";
import { RequestSheet } from "./request-sheet.tsx";

/** No request has failed to start since the last Send. */
const none: NotStarted = { line: "", command: undefined, copyDetails: false };

/**
 * What the form says when a request didn't start (UX check S6, HAL-12390): the "Not started:"
 * line, the refusal's command when it has one, and **Copy details** with what the host said when
 * the line has it.
 */
function useNotStarted(words: EngineWords) {
  const [state, setState] = useState<NotStarted & { readonly error?: unknown }>(none);
  const copyDetails = useCopyDetails();
  const copy = () => void copyDetails(detailsOf(state.line, state.error));
  return {
    line: state.line,
    /** The form's and the sheet's command and **Copy details**, when the line has them. */
    parts: {
      ...(state.command === undefined ? {} : { notStartedCommand: state.command }),
      ...(state.copyDetails ? { onCopyDetails: copy } : {}),
    },
    fail: (error: unknown) => setState({ ...notStartedOf(error, words), error }),
    clear: () => setState(none),
  };
}

/** A phone's **New request** row: 48px, a plus icon, `accent-text`, a `border` line under it. */
const newRequestRowClasses = [
  "flex w-full min-h-touch items-center gap-3 border-b border-border px-4 text-left text-body text-accent-text",
  "transition-colors focus-ring-inset hover:bg-surface-subtle active:bg-surface-subtle",
].join(" ");

/** Said in place of the form while the workflows you can start can't be read (states audit gap 5). */
export const OFFERED_FAILED = "Couldn't load the workflows you can start.";

/** The request a phone's sheet sent and waits on: its run, and the "… started" toast it showed. */
interface SentRequest {
  readonly runId: string;
  readonly hubId: string;
  readonly workflowName: string;
  /** The "… started" toast, which gives way to "… finished" when the run ends without a card. */
  readonly startedToast: string | undefined;
}

/** What the Inbox page needs from the request form, or nothing when there is none to offer. */
export interface RequestPane {
  /** **New request**, for the list's header; `null` with no form. */
  readonly newRequest: ReactNode;
  /** The form for the right pane while no card is open; `null` with no form. */
  readonly form: ReactNode;
  /** The phone's request sheet while it is open; `null` otherwise and on a desktop. */
  readonly sheet: ReactNode;
}

/** Said where the form would be, so a failed read doesn't look like a workspace with none. */
function failedPane(phone: boolean, retry: () => void): RequestPane {
  const line = <QuietLine line={OFFERED_FAILED} retry={retry} />;
  return { newRequest: phone ? line : null, form: phone ? null : line, sheet: null };
}

/** A sent request's toast, "Support reply started" or "… finished", with **Open run** where it can. */
function runToast(
  title: string,
  run: { readonly hubId: string; readonly runId: string },
  openRun: ((hubId: string, runId: string) => void) | undefined,
): ToastMessage {
  return {
    tone: "success",
    title,
    ...(openRun && { action: { label: "Open run", onClick: () => openRun(run.hubId, run.runId) } }),
  };
}

/**
 * The request form's pieces for the Inbox page: the form, **New request** and the text you have
 * typed, which stays here while a card is open. A phone has no pane for the form: **New request**
 * is a row above its list and opens the request sheet (first-run 7.2).
 *
 * @param list The list's column: Esc in the form returns focus to its first row.
 * @param closeItem Closes the open card, so the form shows.
 */
export function useRequestPane(options: {
  /** The Inbox's page state, which can ask for the form (`InboxViewState.requestNewRequest`). */
  readonly view: InboxViewState;
  readonly requests: InboxRequests | undefined;
  readonly phone: boolean;
  readonly list: RefObject<HTMLElement | null>;
  readonly closeItem: () => void;
  readonly words: EngineWords;
  /** Opens a run's page, for **Open run** on the toast; without it the toast has no button. */
  readonly openRun?: ((hubId: string, runId: string) => void) | undefined;
  /** Opens the budget, for **Change budget** under a request the month's budget refused. */
  readonly openBudget?: (() => void) | undefined;
  /** Hears the run a sent request started, so its card can open by itself. */
  readonly onStarted?: ((runId: string) => void) | undefined;
  /** Kept true while a phone's request sheet is open, so the card that arrives counts it as the form. */
  readonly sheetOpen?: MutableRefObject<boolean> | undefined;
  /** A card is open: a phone's request sheet closes, since the card it waited for has arrived. */
  readonly cardOpen?: boolean | undefined;
  /** Focuses the open card's title, once the sheet that covered it has closed. */
  readonly focusCard?: (() => void) | undefined;
  /** The workspace's runs: a phone's sheet also stops waiting when the run it started ends. */
  readonly runs?: RunsList | undefined;
  /**
   * Whether this view shows the form. The list in the window's list column doesn't: its **New
   * request** asks the page beside it for the form (`InboxViewState.requestNewRequest`), as other pages do.
   */
  readonly hasForm?: boolean | undefined;
}): RequestPane {
  const {
    view,
    requests,
    phone,
    list,
    closeItem,
    words,
    openRun,
    openBudget,
    onStarted,
    sheetOpen: shared,
    cardOpen,
    focusCard,
    runs,
    hasForm = true,
  } = options;
  const { list: offered, failed, retry } = useOffered(requests);
  const [draft, setDraft] = useState(emptyDraft);
  const [busy, setBusy] = useState(false);
  // A phone's sheet sent its request and waits for the card, which closes it (first-run 7.2).
  const [waiting, setWaiting] = useState(false);
  const notStarted = useNotStarted(words);
  // The run the waiting sheet started, and what it said when it failed before its card arrived.
  const [sent, setSent] = useState<SentRequest>();
  const [runFailed, setRunFailed] = useState<{ line: string; hubId: string; runId: string }>();
  const runEnd = useRunEnd(runs, waiting ? sent?.runId : undefined);
  const [budgetStop, setBudgetStop] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const toasts = useToastStore();
  const message = useRef<HTMLTextAreaElement>(null);
  const newRequestRow = useRef<HTMLButtonElement>(null);
  const formAsked = useRef(false);
  const [asks, setAsks] = useState(0);
  if (shared !== undefined) shared.current = phone && sheetOpen;
  useEffect(() => {
    if (!cardOpen) return;
    setSheetOpen(false);
    if (!waiting) return;
    // The card the sheet waited for is here: the sent text has done its job.
    setWaiting(false);
    setDraft((d) => ({ ...d, message: "" }));
  }, [cardOpen, waiting]);
  // The run ended before a card came (RS1, HAL-13723). Failed: the sheet stays with the run
  // page's failure line and the message, to send again. Finished: it closes as for a card, and
  // "… finished" takes the place of the "… started" toast, so the close says why (RS2, HAL-13771).
  const finished = useRef(false);
  useEffect(() => {
    if (!waiting || sent === undefined || runEnd === undefined) return;
    setWaiting(false);
    if (runEnd.kind === "failed") {
      setRunFailed({ line: runEnd.line, hubId: runEnd.hubId, runId: sent.runId });
      return;
    }
    finished.current = true;
    setSheetOpen(false);
    setDraft((d) => ({ ...d, message: "" }));
    if (sent.startedToast !== undefined) toasts?.close(sent.startedToast);
    toasts?.show(runToast(`${sent.workflowName} finished`, sent, openRun));
  }, [waiting, sent, runEnd, toasts, openRun]);
  // The sheet gives focus back to New request, which the card hides on a phone: the card's title
  // takes it instead (flow-first-run 4.3). A run that finished without a card gives it to New
  // request itself, as the sheet's opener may have been elsewhere. This runs after the sheet's own
  // clean-up has.
  const sheetWasOpen = useRef(false);
  useEffect(() => {
    if (sheetWasOpen.current && !sheetOpen && cardOpen) focusCard?.();
    else if (sheetWasOpen.current && !sheetOpen && finished.current) newRequestRow.current?.focus();
    if (!sheetOpen) finished.current = false;
    sheetWasOpen.current = sheetOpen;
  }, [sheetOpen, cardOpen, focusCard]);
  const closeLatest = useRef(closeItem);
  closeLatest.current = closeItem;
  // Read when an ask comes: a pane's form takes it without the sheet, which a narrower window
  // would otherwise open later.
  const sheetForm = useRef(phone);
  sheetForm.current = phone;
  useEffect(() => {
    if (!hasForm) return;
    const take = () => {
      if (!view.takeNewRequest()) return;
      const text = view.takeNewRequestText();
      if (text !== undefined)
        setDraft((d) => (d.message.trim() === "" ? { ...d, message: text } : d));
      formAsked.current = true;
      closeLatest.current();
      if (sheetForm.current) setSheetOpen(true);
      setAsks((count) => count + 1);
    };
    take();
    return view.subscribe(take);
  }, [view, hasForm]);
  // Focus goes to Message once the form is in the pane, which may be after the offered list loads.
  // Without requests there will be no form, so an ask doesn't wait for one.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `asks` and `offered` say the form may have appeared.
  useEffect(() => {
    if (requests === undefined) formAsked.current = false;
    if (formAsked.current && message.current !== null) {
      message.current.focus();
      formAsked.current = false;
    }
  }, [asks, offered.length, requests, sheetOpen]);
  if (requests !== undefined && failed) return failedPane(phone, retry);
  if (requests === undefined || offered.length === 0) {
    return { newRequest: null, form: null, sheet: null };
  }
  const send = async (workflow: RequestWorkflow, text: string) => {
    if (busy) return;
    notStarted.clear();
    setRunFailed(undefined);
    setBudgetStop(false);
    setBusy(true);
    try {
      const started = await requests.start(workflow.key, text);
      onStarted?.(started.runId);
      const startedToast = toasts?.show(runToast(`${workflow.name} started`, started, openRun));
      // The sheet keeps the sent text under "Working…" until its card arrives.
      if (phone && sheetOpen) {
        setSent({ ...started, workflowName: workflow.name, startedToast });
        setWaiting(true);
      } else setDraft((d) => ({ ...d, message: "" }));
    } catch (error) {
      notStarted.fail(error);
      setBudgetStop(error instanceof BudgetUsedUp);
    } finally {
      setBusy(false);
    }
  };
  const showForm = () => {
    // The page beside the window's list column holds the form and what took its place, such as
    // an answered view's `afterClose`, so it's the page that has to show it.
    if (!hasForm) {
      view.requestNewRequest();
      return;
    }
    if (phone) {
      formAsked.current = true;
      // Nothing is open here, but what took the form's place goes, for a window that widens.
      closeItem();
      setSheetOpen(true);
      return;
    }
    // The form is in the pane once the card has closed, so Message can take focus.
    flushSync(closeItem);
    shownMessageField(message.current)?.focus();
  };
  // Closing while the card is on its way leaves the run going; the text was sent, so it goes.
  const closeSheet = () => {
    setSheetOpen(false);
    if (!waiting) return;
    setWaiting(false);
    setDraft((d) => ({ ...d, message: "" }));
  };
  const onEscape = () =>
    listRows(list.current)?.querySelector<HTMLElement>('[role="gridcell"]')?.focus();
  return {
    newRequest: phone ? (
      <button ref={newRequestRow} type="button" className={newRequestRowClasses} onClick={showForm}>
        <span className="size-icon-md shrink-0 *:size-full" aria-hidden="true">
          <PlusIcon />
        </span>
        New request
      </button>
    ) : (
      <Tooltip text="New request" isName>
        {(linked) => (
          <Button
            {...linked}
            variant="ghost"
            size="sm"
            icon={<PlusIcon />}
            label="New request"
            onClick={showForm}
          />
        )}
      </Tooltip>
    ),
    form: phone ? null : (
      <RequestForm
        offered={offered}
        draft={draft}
        onDraft={setDraft}
        busy={busy}
        notStarted={notStarted.line}
        {...(budgetStop && openBudget !== undefined && { onChangeBudget: openBudget })}
        {...notStarted.parts}
        onSend={send}
        onEscape={onEscape}
        messageRef={message}
      />
    ),
    sheet:
      phone && sheetOpen ? (
        <RequestSheet
          offered={offered}
          draft={draft}
          onDraft={setDraft}
          busy={busy}
          waiting={waiting}
          notStarted={notStarted.line}
          {...(runFailed !== undefined && {
            runFailed: {
              line: runFailed.line,
              ...(openRun && { openRun: () => openRun(runFailed.hubId, runFailed.runId) }),
            },
          })}
          {...(budgetStop && openBudget !== undefined && { onChangeBudget: openBudget })}
          {...notStarted.parts}
          onSend={send}
          onClose={closeSheet}
          messageRef={message}
        />
      ) : null,
  };
}
