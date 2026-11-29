import type { UpdateStatus, UpdateTrack } from "@halonicjs/studio-services";

/**
 * What Settings reads of the updater's status. The types are the desktop service's, in
 * `@halonicjs/studio-services`; the rules Settings words them by are here.
 */
export type {
  CheckFailure,
  DownloadFailure,
  JustUpdated,
  ManagedUpdates,
  UpdateState,
  UpdateStatus,
  UpdateTrack,
  VersionNotes,
} from "@halonicjs/studio-services";

/** Whether `version` is a Preview build, `0.1.1-preview.42` (HAL-18308). */
export function isPreviewBuild(version: string): boolean {
  return version.includes("-preview.");
}

/**
 * The track the install follows. The shell sends it since HAL-18480; a shell that doesn't counts
 * as the build's own track, as the shell's rule for an install with no choice saved.
 */
export function trackOf(status: UpdateStatus): UpdateTrack {
  return status.track ?? (isPreviewBuild(status.current) ? "preview" : "stable");
}
