import type { PreferenceStore } from "@halonicjs/app";

/** The part of the device's preferences the "Updated to" dialog uses. */
export type SeenStore = Pick<PreferenceStore, "getItem" | "setItem">;

const KEY = "halonic.updater.whatsNewSeen";

/**
 * Whether the "Updated to" dialog for `version` is due on this page, and if so, notes it as
 * shown. The shell says `justUpdated` for the whole first run after an update, so a reload would
 * show it again without this. Without storage, or when it refuses, the dialog shows: missing it
 * would hide the update, and the shell stops saying it at the next start anyway.
 */
export function whatsNewDue(version: string, store: SeenStore | null): boolean {
  if (store === null) return true;
  try {
    if (store.getItem(KEY) === version) return false;
    store.setItem(KEY, version);
  } catch (error) {
    console.error("The updated-to dialog couldn't note that it was shown.", error);
  }
  return true;
}
