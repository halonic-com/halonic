import type { WorkspaceContext } from "@halonicjs/studio-shell";
import { useSyncExternalStore } from "react";
import type { SandboxChoiceHost } from "../sandbox-choice-host.ts";
import type { SandboxChoiceAnswer, SandboxChoiceStore } from "../sandbox-choice-store.ts";
import { type SandboxStatusRow, sandboxStatusView } from "../sandbox-status-view.ts";
import { sandboxChoiceOf, statusInputOf } from "./sandbox-onboarding-host.tsx";
import { SandboxStatusRowView } from "./sandbox-status.tsx";

/**
 * The row's buttons inside Settings › Agent sandbox (`settings.sandbox-onboarding`): the section
 * already has **Set up**, the restart and the sandbox choice's **Change**
 * (`settings.sandbox-choice-in-settings`), which also offers continuing without a sandbox, so the
 * row keeps none of those. **Check again** stays only where the host couldn't answer: it asks the
 * host for the choice again, while the section's own checks the sandbox itself.
 */
export function rowInSection(row: SandboxStatusRow, answer: SandboxChoiceAnswer): SandboxStatusRow {
  const actions =
    answer.kind === "unreachable" ? row.actions.filter((action) => action === "check-again") : [];
  return { ...row, actions };
}

/**
 * The sandbox choice's status row at the top of Settings › Agent sandbox. Like the badge it draws
 * only where the app offers the sandbox choice.
 */
export function SandboxChoiceRow({ context }: { readonly context: WorkspaceContext }) {
  const parts = sandboxChoiceOf(context);
  if (parts === undefined) return null;
  return <Row {...parts} />;
}

interface RowProps {
  readonly choiceHost: SandboxChoiceHost;
  readonly store: SandboxChoiceStore;
  readonly platform: string;
}

function Row({ choiceHost, store, platform }: RowProps) {
  const { answer } = useSyncExternalStore(store.subscribe, store.snapshot);
  const row = rowInSection(sandboxStatusView(statusInputOf(answer, platform)).row, answer);
  return (
    <SandboxStatusRowView
      row={row}
      onAction={(action) => {
        if (action === "check-again") void store.load(choiceHost);
      }}
    />
  );
}
