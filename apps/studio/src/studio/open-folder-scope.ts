import {
  TauriDefinitionStore,
  type TauriFileShell,
  webCryptoDigest,
} from "@halonicjs/adapter-fs-tauri";
import {
  openWorkspace,
  reviewServiceKey,
  type WorkspaceScope,
  workspaceFilesKey,
} from "@halonicjs/app";
import { WorkspaceSaving, type WorkspaceSavingOptions } from "@halonicjs/studio-feature-workspace";
import type { StudioWorkspace } from "@halonicjs/studio-shell";
import type { FolderLayout } from "@halonicjs/workspace";
import type { WorkspaceTrust } from "./workspace-trust.ts";

/** Saves the scope's files by themselves, through the workspace's save state (`workspace.saves-itself`). */
export function savingOf(
  scope: WorkspaceScope,
  workspace: StudioWorkspace,
  name: string,
  onHeld?: WorkspaceSavingOptions["onHeld"],
): WorkspaceSaving {
  return new WorkspaceSaving({
    files: scope.services.get(workspaceFilesKey),
    onChange: (listener) => scope.events.on("files.changed", listener),
    saving: workspace.saving,
    name,
    ...(onHeld === undefined ? {} : { onHeld }),
  });
}

/**
 * The workspace's scope over its folder and its review records, which live in the profile. The
 * review gate takes the folder's `layout`, the same value the Build chat's tools get, so in a code
 * folder both accept a kind's place in `.halonic/` (`app.assistant-no-git-or-halonic`).
 */
export function openFolderScope(
  files: TauriFileShell,
  location: string,
  trust: WorkspaceTrust,
  layout: FolderLayout,
): WorkspaceScope {
  const scope = openWorkspace({
    store: new TauriDefinitionStore(files, location),
    reviewRecords: new TauriDefinitionStore(files, location, { folder: "review" }),
    digest: webCryptoDigest,
    isTrusted: () => trust.isTrusted(),
    layout,
    onListenerError: (error) => console.error(error),
  });
  // A saved change may add something to run, so trust is checked again on what is saved.
  scope.events.on("files.saved", () => void trust.refresh());
  // The Reaches row marks the hosts the assistant added; an Accept may add some (HAL-525).
  const review = scope.services.get(reviewServiceKey);
  trust.followAssistantAdded(
    () => review.assistantAddedHosts(),
    (listener) => review.onDidChange(listener),
  );
  return scope;
}
