import { preferenceStoreKey, type SandboxBackendId } from "@halonicjs/app";
import { useModal, useToastStore } from "@halonicjs/studio-kit";
import type { DialogHostProps, WorkspaceContext } from "@halonicjs/studio-shell";
import { useEffect, useId, useRef, useSyncExternalStore } from "react";
import { SandboxFlowService } from "../../agent-sandbox/sandbox-flow.ts";
import { OPEN_SETTINGS } from "../../agent-sandbox/sandbox-text.ts";
import { AgentSandboxService } from "../../api.ts";
import type { SandboxChoiceHost } from "../sandbox-choice-host.ts";
import { SandboxChoiceHostService, SandboxChoicePlatformService } from "../sandbox-choice-host.ts";
import {
  type SandboxChoiceAnswer,
  type SandboxChoiceSnapshot,
  type SandboxChoiceStore,
  SandboxChoiceStoreService,
} from "../sandbox-choice-store.ts";
import * as text from "../sandbox-choice-text.ts";
import { sandboxChoiceView } from "../sandbox-choice-view.ts";
import { type SandboxStatusInput, sandboxStatusView } from "../sandbox-status-view.ts";
import { SandboxChoiceFlow } from "./sandbox-choice-flow.tsx";
import { SandboxTitleId } from "./sandbox-modal.tsx";

/** "Agents ask before running commands" stays off until the harness really asks (O4). */
export const agentsAsk = false;

/** Below the workspace trust badge (1000): an unprotected sandbox matters, an untrusted workspace more. */
const badgePriority = 900;

/** The status view's input from the store's answer, for `platform` as Node's `process.platform` names it. */
export function statusInputOf(answer: SandboxChoiceAnswer, platform: string): SandboxStatusInput {
  if (answer.kind !== "answered") return answer;
  return {
    kind: "answered",
    choice: answer.choice,
    platform,
    lastCheck: null,
    agentsAsk,
  };
}

/**
 * The first-start sandbox modal and the header badge (`settings.sandbox-onboarding`). It draws
 * only where the app gives the agent sandbox, the choice host, the platform to show it for and the
 * store, so on macOS and Linux nothing shows and Settings › Agent sandbox's Not available stays
 * the only word (D44).
 */
export function SandboxOnboardingHost({ context }: DialogHostProps) {
  const choice = sandboxChoiceOf(context);
  if (choice === undefined) return null;
  return <Onboarding context={context} {...choice} />;
}

/** What the badge, the modal and the row need, where the app offers the sandbox choice. */
export interface SandboxChoiceParts {
  readonly choiceHost: SandboxChoiceHost;
  readonly store: SandboxChoiceStore;
  /** As Node's `process.platform` names it. */
  readonly platform: string;
}

/** The sandbox choice's parts, or none where the app doesn't offer the agent sandbox. */
export function sandboxChoiceOf(context: WorkspaceContext): SandboxChoiceParts | undefined {
  const { services } = context;
  const choiceHost = services.find(SandboxChoiceHostService);
  const store = services.find(SandboxChoiceStoreService);
  const platform = services.find(SandboxChoicePlatformService);
  const offered = services.find(AgentSandboxService) !== undefined;
  if (!offered || choiceHost === undefined || store === undefined || platform === undefined) {
    return undefined;
  }
  return { choiceHost, store, platform };
}

interface OnboardingProps extends SandboxChoiceParts {
  readonly context: WorkspaceContext;
}

function Onboarding({ context, choiceHost, store, platform }: OnboardingProps) {
  const { answer, screen } = useSyncExternalStore(store.subscribe, store.snapshot);
  const preferences = context.services.find(preferenceStoreKey);
  useEffect(() => {
    void store.load(choiceHost, preferences);
  }, [store, choiceHost, preferences]);
  useStatusBadge(context, statusInputOf(answer, platform));
  if (screen === null) return null;
  return (
    <OnboardingModal
      context={context}
      choiceHost={choiceHost}
      store={store}
      platform={platform}
      answer={answer}
      screen={screen}
    />
  );
}

/** Adds the header badge the status view decides, and takes it away when there is none. */
function useStatusBadge(context: WorkspaceContext, input: SandboxStatusInput) {
  const { badges } = context;
  const openSettings = useRef(context.openSettings);
  openSettings.current = context.openSettings;
  const badge = sandboxStatusView(input).badge;
  const label = badge?.label;
  const tone = badge?.tone;
  useEffect(() => {
    if (badges === undefined || label === undefined || tone === undefined) return undefined;
    // No tooltip: it would be read as the badge's description, and the name already says the
    // action, as the kit's other header badges do (SB5).
    return badges.add({
      id: "sandbox-status",
      label,
      tone,
      priority: badgePriority,
      action: OPEN_SETTINGS,
      onSelect: () => openSettings.current?.("agent-sandbox"),
    });
  }, [badges, label, tone]);
}

/**
 * S1, More info, Other options and S6 in a modal `<dialog>` over the window: the kit's `useModal`
 * opens it with `showModal()`, so the window behind is inert and Tab stays inside. Escape closes
 * it, and focus goes back to what had it before it opened (O12).
 */
function OnboardingModal({
  context,
  choiceHost,
  store,
  platform,
  answer,
  screen,
}: OnboardingProps & SandboxChoiceSnapshot) {
  const toasts = useToastStore();
  const dialog = useRef<HTMLDialogElement>(null);
  // The dialog takes its name from the title on screen, so More info, Other options and S6 are
  // read by their own titles, not S1's.
  const titleId = useId();
  useModal(dialog, { initial: () => dialog.current?.querySelector<HTMLElement>("h2") ?? null });
  const save = async (backend: SandboxBackendId | "none") => {
    try {
      await store.save(choiceHost, backend);
      return true;
    } catch (error) {
      // Without the window's toasts, as in a test, the console still gets it.
      if (toasts === null) console.error(error);
      else {
        // Not S6's "We couldn't set this up": Continue without sandbox sets nothing up.
        const line = text.couldntSaveLine(messageOf(error));
        toasts.show({ tone: "danger", title: text.COULDNT_SAVE_TITLE, text: line });
      }
      return false;
    }
  };
  const setUp = async (backend: SandboxBackendId) => {
    if (!(await save(backend))) return;
    // One setup path: the WSL setup runs where Ctrl K's does, and Settings shows its steps.
    if (backend === "srt-wsl") context.services.find(SandboxFlowService)?.request();
    context.openSettings?.("agent-sandbox");
  };
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="m-0 h-full max-h-none w-full max-w-none bg-transparent p-0 outline-none backdrop:bg-transparent open:flex"
      // Escape asks the dialog to cancel: the store closes it, so React and the dialog agree.
      onCancel={(event) => {
        event.preventDefault();
        store.close();
      }}
    >
      <SandboxTitleId.Provider value={titleId}>
        <SandboxChoiceFlow
          view={choiceViewOf(answer, platform)}
          platform={platform}
          onSetUp={(backend) => void setUp(backend)}
          onContinueWithout={() => void save("none")}
          promise={agentsAsk}
          initialScreen={screen ?? "choose"}
          key={screen ?? "choose"}
        />
      </SandboxTitleId.Provider>
    </dialog>
  );
}

function choiceViewOf(answer: SandboxChoiceAnswer, platform: string) {
  if (answer.kind === "checking") return "checking";
  if (answer.kind === "unreachable") return "failed";
  return sandboxChoiceView(answer.choice, platform);
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
