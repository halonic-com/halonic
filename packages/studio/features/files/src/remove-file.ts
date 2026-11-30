import type { ToastStore } from "@halonicjs/studio-kit";
import { errorReasonFor } from "@halonicjs/studio-shell/feature";
import type { FilesHost, RemovedFile } from "./files-host.ts";
import { filesWords } from "./files-words.ts";
import { clearTrashed, markTrashed } from "./trash.ts";

/** The sentence a kinded error of the host gives; anything else gives none, as no system message reaches the user. */
function reasonOf(error: unknown): string | undefined {
  const reason = errorReasonFor(error, "");
  return reason === "" ? undefined : reason;
}

/**
 * The refusal of a delete that trying again can't help: a kinded error with a `fix`, the next step
 * that does help. Its sentence stands alone, with the step under it (rule N6, HAL-12363).
 */
function refusalOf(error: unknown): { readonly reason: string; readonly fix: string } | undefined {
  const reason = reasonOf(error);
  const fix = (error as { fix?: unknown } | null)?.fix;
  return reason === undefined || typeof fix !== "string" || fix === ""
    ? undefined
    : { reason, fix };
}

/** Where focus goes in the tree around a delete: the row after the deleted one, and the restored row. */
export interface RemoveFocus {
  /** The file is in the trash; focus goes to the row that follows. */
  readonly removed?: () => void;
  /** Undo from the toast brought the file back; focus goes to its row. */
  readonly restored?: () => void;
}

/**
 * Brings a deleted file back, or says why it couldn't. Success says nothing: the file's row is back,
 * and `onBack` is called. A failure toast stays with Undo, and an open tab keeps its Undo, so the
 * person can clear the way (such as rename a new file of the same name) and undo again.
 */
async function putBack(
  removed: RemovedFile,
  path: string,
  toasts: ToastStore | null,
  onBack?: () => void,
): Promise<boolean> {
  try {
    await removed.undo();
    clearTrashed(path);
    onBack?.();
    return true;
  } catch (error) {
    const reason = reasonOf(error);
    toasts?.show({
      tone: "danger",
      title: filesWords.couldntPutBack(path),
      ...(reason === undefined ? {} : { text: reason }),
      sticky: true,
      action: {
        label: filesWords.undo,
        onClick: () => void putBack(removed, path, toasts, onBack),
      },
    });
    return false;
  }
}

/**
 * Deletes a file with no dialog: a toast with Undo says it (and, when other files name the file by
 * its id, a second line) with the file's full path, and an open tab of the file says so too. When it can't be deleted, a toast that stays says why and offers Try again, or, when trying again can't help, says what does instead.
 */
export async function removeFile(
  host: Pick<FilesHost, "remove">,
  toasts: ToastStore | null,
  path: string,
  focus: RemoveFocus = {},
): Promise<void> {
  try {
    const removed = await host.remove(path);
    const withLine = removed.places > 0;
    markTrashed(path, { undo: () => putBack(removed, path, toasts) });
    focus.removed?.();
    toasts?.show({
      tone: "success",
      title: filesWords.deleted(path, withLine),
      ...(withLine ? { text: filesWords.deletedPlaces(removed.places) } : {}),
      action: {
        label: filesWords.undo,
        onClick: () => void putBack(removed, path, toasts, focus.restored),
      },
    });
  } catch (error) {
    const refusal = refusalOf(error);
    if (refusal !== undefined) {
      toasts?.show({ tone: "danger", title: refusal.reason, text: refusal.fix, sticky: true });
      return;
    }
    const reason = reasonOf(error);
    toasts?.show({
      tone: "danger",
      title: filesWords.couldntDelete(path, reason),
      sticky: true,
      action: {
        label: filesWords.tryAgain,
        onClick: () => void removeFile(host, toasts, path, focus),
      },
    });
  }
}
