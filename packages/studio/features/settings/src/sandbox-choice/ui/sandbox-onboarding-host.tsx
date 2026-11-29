import { preferenceStoreKey, type SandboxBackendId } from "@halonicjs/app";
import { useModal, useToastStore } from "@halonicjs/studio-kit";
import type { DialogHostProps, WorkspaceContext } from "@halonicjs/studio-shell";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { SandboxFlowService } from "../../agent-sandbox/sandbox-flow.ts";
import { OPEN_SETTINGS } from "../../agent-sandbox/sandbox-text.ts";
import { AgentSandboxService } from "../../api.ts";
import type { SandboxChoiceHost } from "../sandbox-choice-host.ts";
import { SandboxChoiceHostService } from "../sandbox-choice-host.ts";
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

/**
 * Studio offers the agent sandbox on Windows only (D44), and without `AgentSandboxService` this
 * host draws nothing, so where it draws the platform is always Windows.
 */
export const onboardingPlatform = "win32";

/** "Agents ask before running commands" stays off until the harness really asks (O4). */
export const agentsAsk = false;

/** Below the workspace trust badge (1000): an unprotected sandbox matters, an untrusted workspace more. */
const badgePriority = 900;

/** The status view's input from the store's answer. */
export function statusInputOf(answer: SandboxChoiceAnswer): SandboxStatusInput {
  if (answer.kind !== "answered") return answer;
  return {
    kind: "answered",
    choice: answer.choice,
    platform: onboardingPlatform,
    lastCheck: null,
    agentsAsk,
  };
}

/**
 * The first-start sandbox modal and the header badge (`settings.sandbox-onboarding`). It draws
 * only where the app gives the agent sandbox, the choice host and the store, so on macOS and Linux
 * nothing shows and Settings › Agent sandbox's Not available stays the only word (D44).
 */
export function SandboxOnboardingHost({ context }: DialogHostProps) {
  const choiceHost = context.services.find(SandboxChoiceHostService);
  const store = context.services.find(SandboxChoiceStoreService);
  const offered = context.services.find(AgentSandboxService) !== undefined;
  if (!offered || choiceHost === undefined || store === undefined) return null;
  return <Onboarding context={context} choiceHost={choiceHost} store={store} />;
}

interface OnboardingProps {
  readonly context: WorkspaceContext;
  readonly choiceHost: SandboxChoiceHost;
  readonly store: SandboxChoiceStore;
}

function Onboarding({ context, choiceHost, store }: OnboardingProps) {
  const { answer, screen } = useSyncExternalStore(store.subscribe, store.snapshot);
  const preferences = context.services.find(preferenceStoreKey);
  useEffect(() => {
    void store.load(choiceHost, preferences);
  }, [store, choiceHost, preferences]);
  useStatusBadge(context, answer);
  if (screen === null) return null;
  return (
    <OnboardingModal
      context={context}
      choiceHost={choiceHost}
      store={store}
      answer={answer}
      screen={screen}
    />
  );
}

/** Adds the header badge the status view decides, and takes it away when there is none. */
function useStatusBadge(context: WorkspaceContext, answer: SandboxChoiceAnswer) {
  const { badges } = context;
  const openSettings = useRef(context.openSettings);
  openSettings.current = context.openSettings;
  const badge = sandboxStatusView(statusInputOf(answer)).badge;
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
  answer,
  screen,
}: OnboardingProps & SandboxChoiceSnapshot) {
  const toasts = useToastStore();
  const dialog = useRef<HTMLDialogElement>(null);
  useModal(dialog, { initial: () => dialog.current?.querySelector<HTMLElement>("h2") ?? null });
  const save = async (backend: SandboxBackendId | "none") => {
    try {
      await store.save(choiceHost, backend);
      return true;
    } catch (error) {
      // Without the window's toasts, as in a test, the console still gets it.
      if (toasts === null) console.error(error);
      else toasts.show({ tone: "danger", title: text.CANT_TITLE, text: messageOf(error) });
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
      aria-modal="true"
      aria-label={text.TITLE}
      className="m-0 h-full max-h-none w-full max-w-none bg-transparent p-0 outline-none backdrop:bg-transparent open:flex"
      // Escape asks the dialog to cancel: the store closes it, so React and the dialog agree.
      onCancel={(event) => {
        event.preventDefault();
        store.close();
      }}
    >
      <SandboxChoiceFlow
        view={choiceViewOf(answer)}
        platform={onboardingPlatform}
        onSetUp={(backend) => void setUp(backend)}
        onContinueWithout={() => void save("none")}
        promise={agentsAsk}
        initialScreen={screen ?? "choose"}
        key={screen ?? "choose"}
      />
    </dialog>
  );
}

function choiceViewOf(answer: SandboxChoiceAnswer) {
  if (answer.kind === "checking") return "checking";
  if (answer.kind === "unreachable") return "failed";
  return sandboxChoiceView(answer.choice, onboardingPlatform);
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
