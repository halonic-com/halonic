import { type PreferenceStore, preferenceStoreKey, type ServiceRegistry } from "@halonicjs/app";

/** The part of the page's browser storage the preferences use: `window.localStorage` has it. */
export type PageStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/**
 * The device's preferences in the page's browser storage, shared by every window of the app.
 * Keys and values go in as they are, so values the features kept there before stay readable.
 * Another window's change comes in through the window's `storage` event.
 *
 * @example
 * const preferences = new PagePreferences(window.localStorage, window);
 * preferences.setItem("halonic.messenger.activity-open", "open");
 */
export class PagePreferences implements PreferenceStore {
  readonly #storage: PageStorage;
  readonly #events: EventTarget | null;

  /**
   * @param storage where the values are kept, normally `window.localStorage`
   * @param events where the browser fires `storage` events for `storage`, normally `window`
   */
  constructor(storage: PageStorage, events: EventTarget | null) {
    this.#storage = storage;
    this.#events = events;
  }

  getItem(key: string): string | null {
    return this.#storage.getItem(key);
  }

  setItem(key: string, value: string): void {
    this.#storage.setItem(key, value);
  }

  removeItem(key: string): void {
    this.#storage.removeItem(key);
  }

  subscribe(listener: (key: string | null) => void): () => void {
    const events = this.#events;
    if (events === null) return () => {};
    const changed = (event: Event) => {
      const { key, storageArea } = event as StorageEvent;
      // The window fires the event for its session storage too.
      if (storageArea === this.#storage) listener(key);
    };
    events.addEventListener("storage", changed);
    return () => events.removeEventListener("storage", changed);
  }
}

/**
 * Gives a workspace's services the device's {@link PreferenceStore} from the page's browser
 * storage. A page without storage, or one whose storage is turned off (reading it throws), gets
 * none: each feature then keeps its values for this page only.
 *
 * @param services - the services of the workspace that is opening
 * @param page - the page's global object, usually `window`
 * @returns whether the page had storage to provide
 * @throws ServiceError when the key is already provided
 *
 * @example
 * providePagePreferences(scope.services, window);
 */
export function providePagePreferences(
  services: Pick<ServiceRegistry, "provide">,
  page: object,
): boolean {
  const storage = storageOf(page);
  if (storage === undefined) return false;
  const events = page instanceof EventTarget ? page : null;
  services.provide(preferenceStoreKey, new PagePreferences(storage, events));
  return true;
}

function storageOf(page: object): PageStorage | undefined {
  try {
    return (page as { readonly localStorage?: PageStorage | null }).localStorage ?? undefined;
  } catch (error) {
    console.error(
      "The page's storage isn't available; preferences last for this page only.",
      error,
    );
    return undefined;
  }
}
