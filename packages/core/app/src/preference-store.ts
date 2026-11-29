import { type ServiceKey, serviceKey } from "./service-registry.ts";

/**
 * Small values a person's choices leave on this device, by key, so they outlive a restart: read
 * marks, pinned chats, a closed banner, recent workspaces. Keys and values are text. Every window
 * on the device shares them. The Studio keeps them in the page's browser storage; another renderer
 * keeps them where its platform does, under the same keys, so a person's choices carry over.
 *
 * Reads and writes may throw where the platform refuses (storage that is full or turned off);
 * each caller says what that means for its own value.
 */
export interface PreferenceStore {
  /** The value kept under `key`, or `null` when there is none. */
  getItem(key: string): string | null;
  /** Keeps `value` under `key`, in place of the value before. */
  setItem(key: string, value: string): void;
  /** Drops the value kept under `key`, if any. */
  removeItem(key: string): void;
  /**
   * Calls `listener` after another window changed a value, with its key, or with `null` when it
   * dropped them all. This window's own writes aren't told. Returns a function that stops the calls.
   */
  subscribe(listener: (key: string | null) => void): () => void;
}

/**
 * The service key of the device's {@link PreferenceStore}. A feature finds it with `find`: where
 * the platform has none, the feature keeps its values for this page only.
 *
 * @example
 * const marks = new StoredReadMarks(services.find(preferenceStoreKey) ?? null);
 */
export const preferenceStoreKey: ServiceKey<PreferenceStore> =
  serviceKey<PreferenceStore>("platform.preferences");
