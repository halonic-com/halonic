import { TauriDefinitionStore, type TauriFileShell } from "@halonicjs/adapter-fs-tauri";
import {
  reviewServiceKey,
  type ServiceRegistry,
  type WorkspaceScope,
  workspaceFilesKey,
} from "@halonicjs/app";
import { FileReviewService, FilesHostService } from "@halonicjs/studio-feature-files/api";
import { FilesWithErrorsService, type KeyboardPlatform } from "@halonicjs/studio-shell";
import { WorkspaceFilesWithErrors } from "./files-with-errors.ts";
import { WorkspaceFileReview } from "./workspace-file-review.ts";
import { WorkspaceFilesHost } from "./workspace-files-host.ts";

/** What the Files services need from the open folder and the shell. */
export interface FilesServiceParts {
  readonly files: TauriFileShell;
  readonly location: string;
  readonly scope: WorkspaceScope;
  readonly platform: KeyboardPlatform;
}

/**
 * Gives the Files feature the workspace's files (`studio.workspace-files-host`) and the assistant's
 * changes to review in them (`studio.workspace-file-review`), and every feature the files with
 * errors (`studio.files-with-errors`). The files and the errors are checked again after each
 * change and each save; the review service says itself when a file's changes to review change.
 */
export function provideFilesServices(
  services: ServiceRegistry,
  { files, location, scope, platform }: FilesServiceParts,
): void {
  const onChangeOrSave = (listener: () => void) => {
    const stops = [
      scope.events.on("files.changed", listener),
      scope.events.on("files.saved", listener),
    ];
    return () => {
      for (const stop of stops) stop();
    };
  };
  services.provide(
    FilesHostService,
    new WorkspaceFilesHost({
      store: new TauriDefinitionStore(files, location),
      files: services.get(workspaceFilesKey),
      onChange: onChangeOrSave,
      platform,
    }),
  );
  // Code's Changed chip and the file tab's review bar (AI changes 1.2, "In a file").
  services.provide(
    FileReviewService,
    new WorkspaceFileReview({ review: services.get(reviewServiceKey) }),
  );
  services.provide(
    FilesWithErrorsService,
    new WorkspaceFilesWithErrors({
      files: services.get(workspaceFilesKey),
      onChange: onChangeOrSave,
    }),
  );
}
