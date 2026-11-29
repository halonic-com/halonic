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

const loading: FilesToReview = { kind: "loading" };

/** What a read found, with the host it read, so another host's answer is never shown. */
interface FoundBy {
  readonly host: FileReviewHost | undefined;
  readonly found: FilesToReview;
}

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
  const [answer, setAnswer] = useState<FoundBy>({ host: undefined, found: loading });
  const [retrying, setRetrying] = useState(false);
  // The read the effect set up, for Try again; it does nothing once the column is gone.
  const readNow = useRef<() => Promise<void>>(async () => undefined);

  useEffect(() => {
    setRetrying(false);
    if (host === undefined) return;
    // Only the newest read counts, and none after the column is gone.
    let stopped = false;
    let reads = 0;
    const read = async () => {
      if (stopped) return;
      const mine = ++reads;
      const found = await readFiles(host);
      if (stopped || mine !== reads) return;
      setAnswer({ host, found });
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

  if (host === undefined) return undefined;
  // Another workspace's host: what the last one found isn't true here, not even for one frame.
  const found = answer.host === host ? answer.found : loading;
  return { found, retry, retrying };
}
