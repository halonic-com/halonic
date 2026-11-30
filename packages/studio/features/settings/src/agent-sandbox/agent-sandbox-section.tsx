import { type HostSettings, type SandboxStartCheck, sandboxStartCheckKey } from "@halonicjs/app";
import { useSandboxStart } from "@halonicjs/studio-feature-runs/api";
import {
  Button,
  Callout,
  type CalloutAction,
  type CalloutHandle,
  Dialog,
  RefreshIcon,
  StatusChip,
  type StatusChipTone,
  useDoneLabel,
} from "@halonicjs/studio-kit";
import {
  copyDetailsWords,
  type SettingsSectionProps,
  useCopyDetailsInPlace,
} from "@halonicjs/studio-shell";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import {
  type AgentSandboxHost,
  AgentSandboxService,
  HostSettingsService,
  type SandboxChoiceHost,
  SandboxChoiceHostService,
  SandboxChoicePlatformService,
  type UnfencedYesHost,
  UnfencedYesService,
} from "../api.ts";
import {
  followedChoiceHost,
  SandboxChoiceStoreService,
} from "../sandbox-choice/sandbox-choice-store.ts";
import { SandboxChoiceRow } from "../sandbox-choice/ui/sandbox-choice-row.tsx";
import { showUnfinishedSettings } from "../unfinished.ts";
import { NewAgentsRunControl } from "./new-agents-run.tsx";
import { NotAvailableFix, NotAvailableLines } from "./not-available-lines.tsx";
import { SandboxChoiceChange } from "./sandbox-choice-change.tsx";
import {
  type SandboxFacts,
  type SandboxStep,
  type SandboxView,
  sandboxView,
} from "./sandbox-state.ts";
import * as text from "./sandbox-text.ts";
import { UnfencedYesBlock } from "./unfenced-yes.tsx";
import { SandboxUpdateWaiting } from "./update-waiting.tsx";
import { useAgentSandbox } from "./use-agent-sandbox.ts";
import { useStudioStartsUnfenced } from "./use-studio-starts-unfenced.ts";
import { WslRemoveDialog } from "./wsl-remove-dialog.tsx";

/**
 * Settings › Agent sandbox as the settings container shows it. Without a host it reads Not
 * available. Where the app gives the sandbox choice, its status row comes first.
 */
export function AgentSandboxSection({ context, place, surface }: SettingsSectionProps) {
  const host = hostOf(context);
  return (
    <>
      <SandboxChoiceRow context={context} />
      <AgentSandboxHostView
        host={host}
        place={place}
        surface={surface}
        unfencedYes={context.services.find(UnfencedYesService)}
        settings={context.services.get(HostSettingsService)}
        announce={(line) => context.announcer.announce(line)}
        startCheck={context.services.find(sandboxStartCheckKey)}
        choice={choiceOf(context)}
      />
    </>
  );
}

/** The props of {@link AgentSandboxHostView}. */
export interface AgentSandboxHostViewProps {
  readonly host: AgentSandboxHost | undefined;
  readonly place: SandboxFacts["place"];
  /** Where **New agents run** is kept; without it, or before it loads, the control isn't shown. */
  readonly settings?: HostSettings | undefined;
  /** Says a result in the dialog: the settings container's live region. */
  readonly announce: (line: string) => void;
  /**
   * The sandbox's start check, which says why it can't start while the section reads Not available;
   * without it the section has 13.1's one line there.
   */
  readonly startCheck?: SandboxStartCheck | undefined;
  /**
   * The window's yes to run plugin and integration code without the sandbox (R16); without it
   * (served Studio, the demo) the section has no "Plugins and integrations".
   */
  readonly unfencedYes?: UnfencedYesHost | undefined;
  readonly surface?: SettingsSectionProps["surface"] | undefined;
  /** Shows **New agents run**, hidden until it works (`unfinished.ts`). */
  readonly showUnfinished?: boolean;
  /** The sandbox choice behind **Change**; without it (served Studio, macOS, Linux) there is none. */
  readonly choice?: SandboxChoiceAt | undefined;
}

/** The sandbox choice's host and the operating system it is shown for. */
export interface SandboxChoiceAt {
  readonly host: SandboxChoiceHost;
  /** As Node's `process.platform` names it. */
  readonly platform: string;
}

/** The section over a host: its state, its buttons and the Remove dialog. */
export function AgentSandboxHostView({
  host,
  place,
  settings,
  announce,
  startCheck,
  unfencedYes,
  surface,
  showUnfinished = showUnfinishedSettings,
  choice,
}: AgentSandboxHostViewProps) {
  const sandbox = useAgentSandbox(host, place, announce);
  const start = useSandboxStart(startCheck, !sandbox.facts.available);
  const startsUnfenced = useStudioStartsUnfenced(host);
  const [removing, setRemoving] = useState(false);
  // Remove the sandbox… leaves while the removal runs, so focus goes to its step (HAL-15091).
  const status = useRef<HTMLOListElement>(null);
  // When the removal ends its step goes away, so focus goes on to the Callout with its result (C575).
  const result = useRef<CalloutHandle>(null);
  const removal = useRef(false);
  const { running, outcome } = sandbox.facts;
  useEffect(() => {
    if (!removal.current || running !== null || outcome === null) return;
    removal.current = false;
    result.current?.focus();
  }, [running, outcome]);
  const [removingWsl, setRemovingWsl] = useState(false);
  const [reloading, setReloading] = useState(false);
  const tryLoadAgain = () => {
    if (!settings) return;
    setReloading(true);
    settings.load().then(
      () => setReloading(false),
      () => setReloading(false),
    );
  };
  // While New agents run is hidden, so is its Try again.
  const newAgentsSettings = showUnfinished ? settings : undefined;
  let newAgents: ReactNode = null;
  if (newAgentsSettings?.loaded) {
    newAgents = (
      <div className="max-w-90">
        <NewAgentsRunControl
          settings={newAgentsSettings}
          viewOnly={place === "served"}
          studioStartsUnfenced={startsUnfenced}
        />
      </div>
    );
  } else if (newAgentsSettings) {
    newAgents = (
      <div className="flex max-w-90 flex-col items-start gap-2">
        <p className="text-small text-fg-muted">{text.NEW_AGENTS_NOT_LOADED}</p>
        <Button variant="ghost" size="sm" busy={reloading} onClick={tryLoadAgain}>
          {text.TRY_AGAIN}
        </Button>
      </div>
    );
  }
  const wslRemoval =
    host?.removeWslSetup && place === "app" ? (
      <div className="flex max-w-90 flex-col items-start gap-2">
        <p className="text-small text-fg-muted">{text.WSL_REMOVE_LINE}</p>
        <Button variant="ghost" size="sm" onClick={() => setRemovingWsl(true)}>
          {text.WSL_REMOVE_BUTTON}
        </Button>
      </div>
    ) : null;
  return (
    <>
      <AgentSandboxView
        facts={sandbox.facts}
        onSetUp={sandbox.setUp}
        onRemove={() => setRemoving(true)}
        onCheckAgain={sandbox.checkAgain}
        updateWaiting={
          host && sandbox.facts.available ? (
            <SandboxUpdateWaiting host={host} announce={announce} onUpdated={sandbox.checkAgain} />
          ) : null
        }
        statusRef={status}
        resultRef={result}
        notAvailable={
          <NotAvailableLines start={start} viewOnly={place === "served"} announce={announce} />
        }
        newAgents={
          <>
            {choice && place === "app" ? (
              <SandboxChoiceChange
                host={choice.host}
                platform={choice.platform}
                onChanged={sandbox.checkAgain}
              />
            ) : null}
            {wslRemoval}
            {newAgents}
            {unfencedYes ? (
              <UnfencedYesBlock host={unfencedYes} surface={surface} announce={announce} />
            ) : null}
          </>
        }
      />
      {removingWsl && host ? (
        <WslRemoveDialog
          host={host}
          announce={announce}
          onClose={(removed) => {
            setRemovingWsl(false);
            if (removed) sandbox.checkAgain();
          }}
        />
      ) : null}
      {removing ? (
        <Dialog
          title={text.REMOVE_TITLE}
          confirm={{ label: text.REMOVE_CONFIRM, variant: "danger", busyLabel: "Removing…" }}
          cancelLabel={text.REMOVE_CANCEL}
          onConfirm={() => {
            setRemoving(false);
            removal.current = true;
            sandbox.remove();
          }}
          onCancel={() => setRemoving(false)}
          returnFocus={() => status.current}
        >
          <p>
            {text.removeBody(
              sandbox.facts.check.state === "needs-setup" &&
                sandbox.facts.check.accessKept === true,
            )}
          </p>
        </Dialog>
      ) : null}
    </>
  );
}

/** The props of {@link AgentSandboxView}. */
export interface AgentSandboxViewProps {
  readonly facts: SandboxFacts;
  readonly onSetUp: () => void;
  /** Opens the Remove dialog; nothing is removed until it is confirmed. */
  readonly onRemove: () => void;
  readonly onCheckAgain: () => void;
  /** **New agents run**, under the buttons, or nothing when it can't be shown. */
  readonly newAgents?: ReactNode;
  /** "Sandbox update waiting" with **Retry**, under the security updates' warning (HAL-20594). */
  readonly updateWaiting?: ReactNode;
  /** What follows the Not available chip in place of 13.1's one line, when the section can say why. */
  readonly notAvailable?: ReactNode;
  /** The steps while one runs, which take focus when the Remove dialog closes. */
  readonly statusRef?: RefObject<HTMLOListElement | null>;
  /** The Callout with a result, which takes focus when a removal's step goes away. */
  readonly resultRef?: RefObject<CalloutHandle | null>;
}

const chipTones: Record<NonNullable<SandboxView["chip"]>["tone"], StatusChipTone> = {
  attention: "attention",
  neutral: "neutral",
  success: "success",
  warning: "warning",
};

const marks: Record<SandboxStep["mark"], string> = { done: "✓", doing: "◌", waiting: "○" };

/** A note (an earlier setup still running, a removal that worked) reads in the info tone; a failure as a warning. */
function calloutTone(callout: NonNullable<SandboxView["callout"]>): "info" | "warning" {
  return callout.note ? "info" : "warning";
}

/**
 * Settings › Agent sandbox (`settings.agent-sandbox-section`): the chip, the words, the steps while
 * one runs, the failure Callout and the buttons that {@link sandboxView} decides.
 */
export function AgentSandboxView({
  facts,
  onSetUp,
  onRemove,
  onCheckAgain,
  newAgents = null,
  updateWaiting = null,
  notAvailable,
  statusRef,
  resultRef,
}: AgentSandboxViewProps) {
  // In place, as the Callout's own: toasts wait while the Settings dialog is open (C529-5).
  const copyDetails = useCopyDetailsInPlace();
  // The ghost Copy details reads Copied as the Callout's does (`kit.callout-done-label`).
  const copied = useDoneLabel(copyDetailsWords.label, copyDetailsWords.done);
  const view = sandboxView(facts, new Date());
  const copy = () => copyDetails(view.details ?? "");
  const buttons = {
    "check-again": { label: text.CHECK_AGAIN, onClick: onCheckAgain },
    remove: { label: text.REMOVE, onClick: onRemove },
    "copy-details": {
      label: copied.label,
      onClick: () =>
        void copy().then((worked) => {
          if (worked) copied.show();
        }),
    },
  } as const;
  const calloutAction = {
    "try-again": { label: text.TRY_AGAIN, onClick: onSetUp },
    "copy-details": {
      label: copyDetailsWords.label,
      doneLabel: copyDetailsWords.done,
      onClick: copy,
    },
  } as const;
  return (
    <div className="flex max-w-120 flex-col gap-4">
      {view.chip ? (
        // `self-start`: the column stretches its children, and a chip is as wide as its word.
        <span className="self-start">
          <StatusChip tone={chipTones[view.chip.tone]}>{view.chip.label}</StatusChip>
        </span>
      ) : null}
      <Lead
        lead={view.lead}
        notAvailable={facts.available ? checkedNotAvailable(view, onCheckAgain) : notAvailable}
      />
      {view.leadNote ? <p className="text-small">{view.leadNote}</p> : null}
      {facts.securityUpdatesOverdue && facts.available ? (
        <Callout tone="warning">{text.SECURITY_UPDATES_OVERDUE}</Callout>
      ) : null}
      {updateWaiting}
      {/* The default distro first: Docker Desktop connects to the default by itself (HAL-12513). */}
      {facts.defaultDistro && facts.available ? (
        <Callout tone="warning">{text.DEFAULT_DISTRO}</Callout>
      ) : null}
      {facts.check.state === "ready" && facts.check.dockerDesktopVisible && facts.available ? (
        <Callout tone="warning">{text.DOCKER_DESKTOP_VISIBLE}</Callout>
      ) : null}
      {view.callout ? (
        <ResultCallout
          callout={view.callout}
          action={view.callout.action ? calloutAction[view.callout.action] : undefined}
          resultRef={resultRef}
        />
      ) : null}
      {view.steps.length === 0 ? null : (
        <ol
          ref={statusRef}
          tabIndex={-1}
          // Only code focuses it, so it wears the kit's ring, not the browser's outline (C574).
          className="focus-ring flex flex-col gap-1 rounded-sm text-small"
          aria-live="polite"
        >
          {view.steps.map((step) => (
            <li key={step.label}>
              <span aria-hidden="true">{marks[step.mark]} </span>
              {step.label}
              {step.note ? <span className="block text-fg-muted">{step.note}</span> : null}
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-wrap gap-2">
        {view.primary ? (
          <Button variant="secondary" busy={view.primary.busy} onClick={onSetUp}>
            {view.primary.label}
          </Button>
        ) : null}
        {view.secondary.map((action) => (
          <Button
            key={action}
            variant="ghost"
            size="sm"
            {...(action === "check-again" ? { icon: <RefreshIcon /> } : {})}
            busy={action === "check-again" && view.checkBusy}
            onClick={buttons[action].onClick}
          >
            {buttons[action].label}
          </Button>
        ))}
      </div>
      {view.hint ? <p className="text-small text-fg-muted">{view.hint}</p> : null}
      {newAgents}
    </div>
  );
}

/** The Callout with a press's result, which takes focus when a removal's step goes away (C575). */
function ResultCallout({
  callout,
  action,
  resultRef,
}: {
  readonly callout: NonNullable<SandboxView["callout"]>;
  readonly action: CalloutAction | undefined;
  readonly resultRef: RefObject<CalloutHandle | null> | undefined;
}) {
  return (
    <Callout
      tone={calloutTone(callout)}
      announce="focus"
      {...(resultRef ? { ref: resultRef } : {})}
      {...(action ? { action } : {})}
    >
      {callout.line}
    </Callout>
  );
}

/** Why the host's check found the sandbox Not available, or nothing when it didn't. */
function checkedNotAvailable(view: SandboxView, onCheckAgain: () => void): ReactNode {
  if (view.notAvailable === null) return undefined;
  return (
    <NotAvailableFix
      words={view.notAvailable}
      checking={view.checkBusy}
      onCheckAgain={onCheckAgain}
    />
  );
}

/** The words under the chip: the Not available lines where the section has them, else the view's lead. */
function Lead({ lead, notAvailable }: { readonly lead: string; readonly notAvailable: ReactNode }) {
  if (notAvailable !== undefined && notAvailable !== null) return notAvailable;
  return lead === "" ? null : <p className="text-small">{lead}</p>;
}

/**
 * The sandbox choice, when the app gives both its host and the operating system to show it for.
 * Where the window keeps the choice for the badge and the status row, **Change** saves through it,
 * so they follow the pick (`settings.sandbox-onboarding`).
 */
function choiceOf(context: SettingsSectionProps["context"]): SandboxChoiceAt | undefined {
  const host = context.services.find(SandboxChoiceHostService);
  const platform = context.services.find(SandboxChoicePlatformService);
  if (host === undefined || platform === undefined) return undefined;
  const store = context.services.find(SandboxChoiceStoreService);
  return { host: store === undefined ? host : followedChoiceHost(host, store), platform };
}

/** The app's sandbox host, or none when the app gives none (served Studio, or a build without it). */
function hostOf(context: SettingsSectionProps["context"]): AgentSandboxHost | undefined {
  return context.services.find(AgentSandboxService);
}
