import { errorReasonFor, type ServiceLookup } from "@halonicjs/studio-shell";
import { useCallback, useEffect, useRef, useState } from "react";
import { type FileReviewHost, FileReviewService } from "../file-review.ts";

/** The files with the assistant's changes to review, as Code's Changed chip shows them. */
export type FilesToReview =
  | { readonly kind: "loading" }
  | { readonly kind: "ready"; readonly paths: ReadonlySet<string> }
  | { readonly kind: "error"; readonly reason: string };

/** What {@link useFilesToReview} gives the column: the files, and a way to read them again. */
export interface FilesToReviewView {
  readonly found: FilesToReview;
  /** Reads the files again, as Try again does after a failed read. */
  readonly retry: () => void;
  /** A Try again's read hasn't answered yet. */
  readonly retrying: boolean;
}

// One object, so setting it again on a new host's first read draws nothing anew.
const loading: FilesToReview = { kind: "loading" };

/** One read of the files to review: what it found, or why it couldn't. */
async function readFiles(host: FileReviewHost): Promise<FilesToReview> {
  try {
    return { kind: "ready", paths: new Set(await host.filesToReview()) };
  } catch (error) {
    return { kind: "error", reason: errorReasonFor(error) };
  }
}

/**
 * The files with changes to review (`files.code-list-changed-chip`), read again each time the app
 * says they may have changed; `undefined` where the app gives no review service.
 */
export function useFilesToReview(services: ServiceLookup): FilesToReviewView | undefined {
  const host = services.find(FileReviewService);
  const [found, setFound] = useState<FilesToReview>(loading);
  const [retrying, setRetrying] = useState(false);
  // The read the effect set up, for Try again; it does nothing once the column is gone.
  const readNow = useRef<() => Promise<void>>(async () => undefined);

  useEffect(() => {
    // Another workspace's host: what the last one found isn't true here (no number, no line).
    setFound(loading);
    setRetrying(false);
    if (host === undefined) return;
    // Only the newest read counts, and none after the column is gone.
    let stopped = false;
    let reads = 0;
    const read = async () => {
      if (stopped) return;
      const mine = ++reads;
      const answer = await readFiles(host);
      if (stopped || mine !== reads) return;
      setFound(answer);
      setRetrying(false);
    };
    readNow.current = read;
    void read();
    const unsubscribe = host.subscribeAll(() => void read());
    return () => {
      stopped = true;
      readNow.current = async () => undefined;
      unsubscribe();
    };
  }, [host]);

  const retry = useCallback(() => {
    setRetrying(true);
    void readNow.current();
  }, []);

  return host === undefined ? undefined : { found, retry, retrying };
}
