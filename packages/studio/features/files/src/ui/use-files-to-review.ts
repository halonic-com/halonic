import { errorReasonFor, type ServiceLookup } from "@halonicjs/studio-shell";
import { useEffect, useState } from "react";
import { FileReviewService } from "../file-review.ts";

/** The files with the assistant's changes to review, as Code's Changed chip shows them. */
export type FilesToReview =
  | { readonly kind: "loading" }
  | { readonly kind: "ready"; readonly paths: ReadonlySet<string> }
  | { readonly kind: "error"; readonly reason: string };

/**
 * The files with changes to review (`files.code-list-changed-chip`), read again each time the app
 * says they may have changed; `undefined` where the app gives no review service.
 */
export function useFilesToReview(services: ServiceLookup): FilesToReview | undefined {
  const host = services.find(FileReviewService);
  const [found, setFound] = useState<FilesToReview>({ kind: "loading" });

  useEffect(() => {
    if (host === undefined) return;
    // Only the newest read counts, and none after the column is gone.
    let stopped = false;
    let reads = 0;
    const read = () => {
      const mine = ++reads;
      const current = () => !stopped && mine === reads;
      return host.filesToReview().then(
        (paths) => current() && setFound({ kind: "ready", paths: new Set(paths) }),
        (error: unknown) => current() && setFound({ kind: "error", reason: errorReasonFor(error) }),
      );
    };
    void read();
    // A late call after the column is gone reads nothing.
    const unsubscribe = host.subscribeAll(() => {
      if (!stopped) void read();
    });
    return () => {
      stopped = true;
      unsubscribe();
    };
  }, [host]);

  return host === undefined ? undefined : found;
}
