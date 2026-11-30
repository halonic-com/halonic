import { shortRunId } from "@halonicjs/app";
import { Button, CloseIcon, EmptyState, List, StatusChip } from "@halonicjs/studio-kit";
import { type EngineWords, PageBackLinkSlot } from "@halonicjs/studio-shell";
import { createContext, type ReactNode, useContext, useRef } from "react";
import type { SourcedRun } from "../api.ts";
import { FailureReason, RefreshFailedLine } from "../load-failure.tsx";
import { runPageWords } from "../run-words.ts";
import type { RunAgain } from "./run-again.ts";
import { RunAgainFailed } from "./run-again-failed.tsx";
import { type RunPageContext, runHeader } from "./run-page-model.ts";

/**
 * Whether the run's title shows on a phone too. A run's own tab hides it there, as the top bar
 * names the run; in the Runs page's content pane the top bar says "Runs", so the pane shows it
 * (`runs.list-column`).
 */
const TitleOnPhone = createContext(false);

/**
 * Shows the run's title on a phone for the run pages inside it, as the Runs page's content pane
 * does.
 */
export function RunTitleOnPhone({ children }: { readonly children: ReactNode }) {
  return <TitleOnPhone value={true}>{children}</TitleOnPhone>;
}

/** The words of the run's close button in the Runs page's content pane (`runs.list-column`). */
export const runCloseWords = {
  close: "Close run",
} as const;

/**
 * How the Runs page's content pane closes its run, beside the list: the header's ✕ calls it. A
 * run's own tab, and the pane in one pane, which has **Back to Runs**, have none.
 */
const CloseRun = createContext<(() => void) | undefined>(undefined);

/** Gives the run pages inside it the ✕ beside their title, which closes the run with `close`. */
export function RunPaneClose({
  close,
  children,
}: {
  readonly close: (() => void) | undefined;
  readonly children: ReactNode;
}) {
  return <CloseRun value={close}>{children}</CloseRun>;
}

/** How the content pane closes its run beside the list; `undefined` in a tab or in one pane. */
export function useCloseRun(): (() => void) | undefined {
  return useContext(CloseRun);
}

/**
 * The ✕ at the right of the run page's title in the Runs page's content pane beside the list,
 * whether the run shows or not yet (`runs.list-column`); nothing elsewhere.
 */
export function CloseRunButton() {
  const close = useContext(CloseRun);
  if (close === undefined) return null;
  return (
    <Button variant="ghost" icon={<CloseIcon />} label={runCloseWords.close} onClick={close} />
  );
}

/** What stands where the receipt and Every step go while the log isn't read: a skeleton, or why not. */
export function LogUnread({
  failure,
  retry,
  engine,
}: {
  readonly failure: unknown;
  readonly retry: () => void;
  readonly engine: EngineWords;
}) {
  if (failure === undefined) {
    return (
      <List
        label={runPageWords.loadingLog}
        rows={[]}
        loading
        loadingLabel={runPageWords.loadingLog}
      />
    );
  }
  return (
    <EmptyState
      tone="error"
      align="start"
      title={runPageWords.logFailed}
      description={<FailureReason what={runPageWords.logFailed} error={failure} engine={engine} />}
      action={{ label: "Try again", onClick: retry }}
    />
  );
}

/** The header, the line when a later read failed, then what goes under them. */
export function RunLayout({
  run,
  context,
  refreshError,
  engine,
  phone,
  runAgain,
  runAgainInBanner,
  children,
}: {
  readonly run: SourcedRun;
  readonly context: RunPageContext;
  /** Why the latest read of the runs failed; the page keeps what it showed. */
  readonly refreshError: unknown;
  readonly engine: EngineWords;
  readonly phone: boolean;
  readonly runAgain: RunAgain | undefined;
  /** Whether the failed banner offers Run again; the header doesn't then, so the page has one. */
  readonly runAgainInBanner: boolean;
  readonly children: ReactNode;
}) {
  const header = runHeader(run, context);
  const titleOnPhone = useContext(TitleOnPhone);
  const titleHidden = phone && !titleOnPhone;
  // Run again, in the header or in the failed banner, takes focus once Review has trusted the workspace.
  const page = useRef<HTMLDivElement>(null);
  const focusRunAgain = () =>
    [...(page.current?.querySelectorAll("button") ?? [])]
      .find((button) => button.textContent === runPageWords.runAgain)
      ?.focus();
  return (
    <div
      ref={page}
      className={`flex w-full min-w-0 flex-col gap-4 ${phone ? "px-4 py-4" : "px-6 py-5"}`}
    >
      <PageBackLinkSlot />
      <header className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-small text-fg-muted">{header.kindLabel}</p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className={titleHidden ? "sr-only" : "text-title"}>{header.title}</h1>
            <StatusChip tone={header.chip.tone} dot={header.chip.dot}>
              {header.chip.word}
            </StatusChip>
            {runAgain === undefined || runAgainInBanner ? null : (
              <Button variant="secondary" size="sm" busy={runAgain.busy} onClick={runAgain.start}>
                {runPageWords.runAgain}
              </Button>
            )}
          </div>
          <p className="text-small text-fg-muted">{header.line}</p>
          {header.catchUpLine === undefined ? null : (
            <p className="text-small text-fg-muted">{header.catchUpLine}</p>
          )}
        </div>
        <CloseRunButton />
      </header>
      <RunAgainFailed runAgain={runAgain} engine={engine} onTrusted={focusRunAgain} />
      {refreshError === undefined ? null : (
        <RefreshFailedLine
          what={runPageWords.refreshFailed(shortRunId(run.summary.id))}
          error={refreshError}
          engine={engine}
        />
      )}
      {children}
    </div>
  );
}
