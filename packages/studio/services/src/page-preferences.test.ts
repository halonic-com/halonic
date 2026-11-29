import { preferenceStoreKey, ServiceRegistry } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type PageStorage, providePagePreferences } from "./page-preferences.ts";

/** A page's browser storage that keeps its keys in a map, as `localStorage` does. */
function pageStorage(kept: Record<string, string> = {}): PageStorage {
  const values = new Map(Object.entries(kept));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

/** A page with browser storage that fires `storage` events, as `window` does. */
function pageWith(storage: PageStorage): EventTarget & { readonly localStorage: PageStorage } {
  return Object.assign(new EventTarget(), { localStorage: storage });
}

function storageEvent(key: string | null, storageArea: unknown): Event {
  return Object.assign(new Event("storage"), { key, storageArea });
}

afterEach(() => {
  vi.restoreAllMocks();
});

verifies("services.page-preferences", () => {
  describe("providePagePreferences", () => {
    it("reads a value kept before under the same key, and writes and drops values there", () => {
      const storage = pageStorage({ "halonic.messenger.activity-open": "closed" });
      const services = new ServiceRegistry();
      expect(providePagePreferences(services, pageWith(storage))).toBe(true);
      const preferences = services.get(preferenceStoreKey);
      expect(preferences.getItem("halonic.messenger.activity-open")).toBe("closed");
      preferences.setItem("halonic.inbox.read", "{}");
      expect(storage.getItem("halonic.inbox.read")).toBe("{}");
      preferences.removeItem("halonic.inbox.read");
      expect(storage.getItem("halonic.inbox.read")).toBeNull();
    });

    it("tells subscribers the key another window changed, or null when it cleared the storage", () => {
      const storage = pageStorage();
      const page = pageWith(storage);
      const services = new ServiceRegistry();
      providePagePreferences(services, page);
      const told: (string | null)[] = [];
      const stop = services.get(preferenceStoreKey).subscribe((key) => told.push(key));
      page.dispatchEvent(storageEvent("halonic.inbox.read", storage));
      page.dispatchEvent(storageEvent(null, storage));
      // The window's session storage isn't the preferences.
      page.dispatchEvent(storageEvent("halonic.inbox.read", pageStorage()));
      stop();
      page.dispatchEvent(storageEvent("halonic.inbox.read", storage));
      expect(told).toEqual(["halonic.inbox.read", null]);
    });

    it("tells nothing on a page without storage events", () => {
      const services = new ServiceRegistry();
      providePagePreferences(services, { localStorage: pageStorage() });
      const listener = vi.fn();
      services.get(preferenceStoreKey).subscribe(listener)();
      expect(listener).not.toHaveBeenCalled();
    });

    it("provides none on a page without storage", () => {
      const services = new ServiceRegistry();
      expect(providePagePreferences(services, {})).toBe(false);
      expect(services.has(preferenceStoreKey)).toBe(false);
    });

    it("provides none, and logs why, when the page's storage is turned off", () => {
      const logged = vi.spyOn(console, "error").mockImplementation(() => {});
      const page = {
        get localStorage(): PageStorage {
          throw new Error("SecurityError");
        },
      };
      const services = new ServiceRegistry();
      expect(providePagePreferences(services, page)).toBe(false);
      expect(services.has(preferenceStoreKey)).toBe(false);
      expect(logged).toHaveBeenCalledOnce();
    });
  });
});
