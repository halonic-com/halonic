import type { WorkspaceContext } from "@halonicjs/studio-shell";
import { useSyncExternalStore } from "react";
import { AgentSandboxService } from "../../api.ts";
import { SandboxChoiceHostService } from "../sandbox-choice-host.ts";
import { type SandboxChoiceAnswer, SandboxChoiceStoreService } from "../sandbox-choice-store.ts";
import {
  type SandboxStatusAction,
  type SandboxStatusRow,
  sandboxStatusView,
} from "../sandbox-status-view.ts";
import { statusInputOf } from "./sandbox-onboarding-host.tsx";
import { SandboxStatusRowView } from "./sandbox-status.tsx";

/**
 * The row's buttons once Settings › Agent sandbox has its own (`settings.sandbox-onboarding`): the
 * section's **Set up** and its restart already do those jobs, so the row drops them and offers
 * **Change** in their place, the one way to pick another backend. **Check again** stays only where
 * the host couldn't answer, since it asks the host for the choice again and the section's checks
 * the sandbox itself.
 */
export function rowInSection(row: SandboxStatusRow, answer: SandboxChoiceAnswer): SandboxStatusRow {
  const sectionHasIt = (action: SandboxStatusAction) =>
    action === "set-up" ||
    action === "restart" ||
    (action === "check-again" && answer.kind !== "unreachable");
  const kept = row.actions.filter((action) => !sectionHasIt(action));
  const dropped = kept.length < row.actions.length;
  const pickAnother =
    dropped && answer.kind === "answered" && !kept.includes("change") ? ["change" as const] : [];
  return { ...row, actions: [...kept, ...pickAnother] };
}

/**
 * The sandbox choice's status row at the top of Settings › Agent sandbox. Like the badge it draws
 * only where the app gives the agent sandbox and the choice host. **Change** opens the cards and
 * **Turn off** the confirmation, in the onboarding modal.
 */
export function SandboxChoiceRow({ context }: { readonly context: WorkspaceContext }) {
  const choiceHost = context.services.find(SandboxChoiceHostService);
  const store = context.services.find(SandboxChoiceStoreService);
  const offered = context.services.find(AgentSandboxService) !== undefined;
  const snapshot = useSyncExternalStore(
    (onChange) => store?.subscribe(onChange) ?? (() => undefined),
    () => store?.snapshot(),
  );
  if (!offered || choiceHost === undefined || store === undefined || snapshot === undefined) {
    return null;
  }
  const { answer } = snapshot;
  const row = rowInSection(sandboxStatusView(statusInputOf(answer)).row, answer);
  const onAction = (action: SandboxStatusAction) => {
    if (action === "change") store.open("options");
    else if (action === "turn-off") store.open("confirm-none");
    else if (action === "check-again") void store.load(choiceHost);
  };
  return <SandboxStatusRowView row={row} onAction={onAction} />;
}
