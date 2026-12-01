import type { DefinitionStore, Digest } from "@halonicjs/ports";
import type { FolderLayout } from "@halonicjs/workspace";
import type { ListenerErrorHandler } from "./event-bus.ts";
import { ReviewService } from "./review-service.ts";
import type { Trash } from "./review-types.ts";
import { ReviewingDefinitionStore } from "./reviewing-store.ts";
import { serviceKey } from "./service-registry.ts";
import { WorkspaceFiles } from "./workspace-files.ts";
import { WorkspaceScope, type WorkspaceScopeOptions } from "./workspace-scope.ts";

/** The files of the open workspace, with their unsaved changes and undo. */
export const workspaceFilesKey = serviceKey<WorkspaceFiles>("workspace.files");

/** The assistant's changes to review in the open workspace. */
export const reviewServiceKey = serviceKey<ReviewService>("workspace.review");

/** What {@link openWorkspace} needs. */
export interface OpenWorkspaceOptions {
  /** Where the workspace files live. */
  store: DefinitionStore;
  /**
   * The store for the review records: rooted at the workspace's review
   * folder in the profile (`reviewFolder()` of `workspaceFolders`), never
   * in the workspace (HAL-3417).
   */
  reviewRecords: DefinitionStore;
  /** Hashes file text: the review records and the write-if-unchanged check need it. */
  digest: Digest;
  /**
   * Whether the workspace is trusted now, read on every write the assistant
   * asks for: while it isn't, the assistant may write only Halonic items.
   */
  isTrusted: () => boolean;
  /**
   * Where the folder keeps its items, as `folderLayoutOf` tells: in a code
   * folder the assistant may write a kind's place in `.halonic/`. A
   * workspace project by default.
   */
  layout?: FolderLayout;
  /**
   * Where a saved delete goes, so its text is kept (save model 4.2). It must
   * work over the same store as `store`. Without it a delete removes the file.
   */
  trash?: Trash;
  /** Receives the error of an event listener that threw; see {@link WorkspaceScopeOptions}. */
  onListenerError: ListenerErrorHandler;
  /** Tells this opening apart from earlier ones in event envelope ids; see {@link WorkspaceScopeOptions}. */
  openId?: string;
}

/**
 * Opens a workspace: a new scope with the workspace files and the
 * assistant's changes to review as services, and the kernel's own commands (`workspace.save`, `workspace.undo`,
 * `workspace.redo`). Features add their services and commands to the scope
 * it returns; `close()` disposes all of them.
 *
 * @example
 * const folders = await workspaceFolders(profile, workspaceRealPath, digest);
 * const scope = openWorkspace({
 *   store,
 *   reviewRecords: new FolderDefinitionStore(folders.reviewFolder()),
 *   digest,
 *   isTrusted: () => trusted,
 *   onListenerError: (error) => log.error(error),
 * });
 * scope.services.get(workspaceFilesKey).change("Added an agent", { "hubs/p/agents/a.agent.yaml": "name: A\n" });
 * await scope.commands.execute("workspace.save");
 */
export function openWorkspace(options: OpenWorkspaceOptions): WorkspaceScope {
  const scope = new WorkspaceScope({
    location: options.store.location,
    onListenerError: options.onListenerError,
    ...(options.openId === undefined ? {} : { openId: options.openId }),
  });
  const review = scope.services.provide(
    reviewServiceKey,
    new ReviewService({
      store: options.store,
      records: options.reviewRecords,
      digest: options.digest,
      isTrusted: options.isTrusted,
      ...(options.layout === undefined ? {} : { layout: options.layout }),
      ...(options.trash === undefined ? {} : { trash: options.trash }),
      onListenerError: options.onListenerError,
    }),
  );
  // Everything but the review service writes through the review service's
  // write hook, so a reviewed file's baseline moves along with every edit.
  const store = new ReviewingDefinitionStore(options.store, review.writer);
  // A saved delete goes to the trash the same way: through the write hook.
  const { trash } = options;
  const reviewedTrash: Trash | undefined =
    trash === undefined
      ? undefined
      : { moveToTrash: store.moveToTrash, restore: (id) => trash.restore(id) };
  const files = scope.services.provide(
    workspaceFilesKey,
    new WorkspaceFiles(store, scope.events, options.digest, reviewedTrash),
  );
  scope.commands.register("workspace.save", () => files.save());
  scope.commands.register("workspace.undo", () => files.undo());
  scope.commands.register("workspace.redo", () => files.redo());
  return scope;
}
