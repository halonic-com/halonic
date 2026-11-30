// The settings kept where Halonic runs, for every workspace on that
// computer: the assistant and the sandbox default (T11 spec section 6,
// `settings.ai-agent.device-wide`; design on HAL-6159). Studio's host
// sections read and save them here, and see changes the CLI or another
// window made.

import { type HostSettingsStore, type HostSettingValue, isHostSettingKey } from "@halonicjs/ports";
import { type ServiceKey, serviceKey } from "./service-registry.ts";

/**
 * One host setting: its key in the store, the value it has when none is
 * saved or the saved one doesn't fit, and the check a value must pass.
 */
export interface HostSetting<T extends HostSettingValue> {
  readonly key: string;
  readonly fallback: T;
  readonly accepts: (value: unknown) => value is T;
}

/**
 * Defines a host setting.
 *
 * @throws RangeError when the key isn't one a store can save, or `accepts` refuses the fallback
 *
 * @example
 * const turnLimit = hostSetting("assistant.turn-limit", 16, (value): value is number =>
 *   Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 64);
 */
export function hostSetting<T extends HostSettingValue>(
  key: string,
  fallback: T,
  accepts: (value: unknown) => value is T,
): HostSetting<T> {
  if (!isHostSettingKey(key)) {
    throw new RangeError(`${JSON.stringify(key)} can't name a host setting.`);
  }
  if (!accepts(fallback)) {
    throw new RangeError(`The fallback for ${key} doesn't pass its own check.`);
  }
  return { key, fallback, accepts };
}

/**
 * Called with the keys whose saved value changed: for {@link HostSettings.onChange}, only
 * changes made elsewhere (the CLI or another window); for {@link HostSettings.onUpdate}, this
 * object's own saves too.
 */
export type HostSettingsListener = (keys: readonly string[]) => void;

/** How a {@link HostSettings} reports what it can't throw. */
export interface HostSettingsOptions {
  /**
   * Called when a re-read after a change fails, such as while the file is
   * busy; the values from before stay and no listener is called. Studio
   * and the CLI log it. Nothing by default.
   */
  readonly onRefreshError?: (error: unknown) => void;
}

/**
 * The host settings for Studio and the CLI, over a {@link HostSettingsStore}.
 * A saved value that doesn't pass its setting's check reads as the
 * setting's fallback, silently, so a hand-edited file never stops Settings
 * from opening.
 *
 * Saves and re-reads run one at a time, in order. `onChange` listeners
 * hear only changes made elsewhere; `onUpdate` listeners also hear this
 * object's own `set` and `reset`, once saved, when the value really
 * changed. A re-read that fails keeps the values from before, calls no
 * listener and goes to `onRefreshError`; the next change reads again.
 *
 * @example
 * const settings = new HostSettings(store);
 * await settings.load();
 * settings.get(turnLimit); // 16 when none is saved
 * await settings.set(turnLimit, 20);
 * const stop = settings.onUpdate((keys) => refresh(keys));
 */
export class HostSettings {
  readonly #store: HostSettingsStore;
  readonly #onRefreshError: (error: unknown) => void;
  readonly #changeListeners = new Set<HostSettingsListener>();
  readonly #updateListeners = new Set<HostSettingsListener>();
  #values: Readonly<Record<string, HostSettingValue>> = {};
  #loaded = false;
  #queue: Promise<void> = Promise.resolve();
  #refreshQueued = false;
  #stopWatching: (() => void) | undefined;

  constructor(store: HostSettingsStore, options: HostSettingsOptions = {}) {
    this.#store = store;
    this.#onRefreshError = options.onRefreshError ?? (() => undefined);
  }

  /**
   * Reads the saved settings, and from the first load on watches them. The
   * watch starts before the read, so a change made during it isn't missed.
   *
   * @throws the store's error when they can't be read: Studio shows "Couldn't load …"
   */
  async load(): Promise<void> {
    await this.#enqueue(async () => {
      const starts = this.#stopWatching === undefined;
      // A change during the read only queues one re-read after it.
      this.#stopWatching ??= this.#store.watch(() => this.#refresh());
      try {
        this.#values = await this.#store.read();
      } catch (error) {
        // Not loaded, so not watching either, as before the first load.
        if (starts) this.close();
        throw error;
      }
      this.#loaded = true;
    });
  }

  /** Whether {@link HostSettings.load} has succeeded, so {@link HostSettings.get} may be called. */
  get loaded(): boolean {
    return this.#loaded;
  }

  /**
   * The setting's value, or its fallback when none is saved or the saved one doesn't fit.
   *
   * @throws Error before {@link HostSettings.load} has succeeded
   */
  get<T extends HostSettingValue>(setting: HostSetting<T>): T {
    if (!this.#loaded) {
      throw new Error("Load the host settings before reading one.");
    }
    const value = this.#values[setting.key];
    return setting.accepts(value) ? value : setting.fallback;
  }

  /**
   * Saves the setting's value. When the save fails, it throws and the value
   * from before stays, so Studio can put the control back and say so.
   *
   * @throws RangeError when the setting's check refuses the value; nothing is saved
   */
  async set<T extends HostSettingValue>(setting: HostSetting<T>, value: T): Promise<void> {
    if (!setting.accepts(value)) {
      throw new RangeError(`That value doesn't fit ${setting.key}; nothing was saved.`);
    }
    // A copy, through JSON as the store keeps it, so the caller's later changes don't reach it.
    const copy = JSON.parse(JSON.stringify(value)) as T;
    await this.#enqueue(async () => {
      await this.#store.set(setting.key, copy);
      const before = this.#values;
      this.#values = { ...before, [setting.key]: copy };
      this.#notify(changedKeys(before, this.#values), "own");
    });
  }

  /**
   * Puts the setting back to its fallback by removing its saved value, so a
   * later fallback applies too. When the removal fails, it throws and the
   * value from before stays.
   */
  async reset<T extends HostSettingValue>(setting: HostSetting<T>): Promise<void> {
    await this.#enqueue(async () => {
      await this.#store.remove(setting.key);
      const before = this.#values;
      const values = { ...before };
      delete values[setting.key];
      this.#values = values;
      this.#notify(changedKeys(before, values), "own");
    });
  }

  /** Calls `listener` with the keys that changed elsewhere. Returns the stop function. */
  onChange(listener: HostSettingsListener): () => void {
    return subscribe(this.#changeListeners, listener);
  }

  /**
   * Calls `listener` with the keys that changed, here or elsewhere: this object's own `set`
   * and `reset` once saved, and what `onChange` reports. Returns the stop function.
   */
  onUpdate(listener: HostSettingsListener): () => void {
    return subscribe(this.#updateListeners, listener);
  }

  /** Stops watching the store. Saved values stay readable. */
  close(): void {
    this.#stopWatching?.();
    this.#stopWatching = undefined;
  }

  #refresh(): void {
    // One re-read waiting is enough: it reads everything that changed before it starts.
    if (this.#refreshQueued) return;
    this.#refreshQueued = true;
    void this.#enqueue(async () => {
      this.#refreshQueued = false;
      // A load that failed after the watch started has nothing to compare with.
      if (!this.#loaded) return;
      const before = this.#values;
      const after = await this.#store.read();
      this.#values = after;
      this.#notify(changedKeys(before, after), "elsewhere");
    }).catch((error: unknown) => {
      try {
        this.#onRefreshError(error);
      } catch {
        // A failing report doesn't make the watch fail.
      }
    });
  }

  #notify(keys: readonly string[], madeBy: "own" | "elsewhere"): void {
    if (keys.length === 0) return;
    const listeners = [...this.#updateListeners];
    // Own saves stay out of `onChange`, so a follower that saves doesn't hear itself.
    if (madeBy === "elsewhere") listeners.push(...this.#changeListeners);
    for (const listener of listeners) {
      try {
        listener(keys);
      } catch {
        // One failing listener doesn't keep the change from the others.
      }
    }
  }

  #enqueue(work: () => Promise<void>): Promise<void> {
    const next = this.#queue.then(work);
    this.#queue = next.catch(() => undefined);
    return next;
  }
}

function subscribe(
  listeners: Set<HostSettingsListener>,
  listener: HostSettingsListener,
): () => void {
  // A wrapper, so the same function subscribed twice is called twice and stops once each.
  const call: HostSettingsListener = (keys) => listener(keys);
  listeners.add(call);
  return () => {
    listeners.delete(call);
  };
}

/** The keys whose value differs, compared as the store keeps them: through JSON. */
function changedKeys(
  before: Readonly<Record<string, HostSettingValue>>,
  after: Readonly<Record<string, HostSettingValue>>,
): string[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]),
  );
}

/**
 * The service key of the {@link HostSettings} every workspace on this computer shares. Studio's
 * Settings feature names it `HostSettingsService`; a feature that must boot without screens takes
 * it from here instead, so it doesn't load Settings' screens.
 */
export const hostSettingsKey: ServiceKey<HostSettings> = serviceKey<HostSettings>("settings.host");
