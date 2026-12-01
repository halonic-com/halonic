import { verifies } from "@halonicjs/testing-spec";
import { expect, it, vi } from "vitest";
import { type ChatPinStorage, HomeChatPins, pinnedFirst } from "./chat-pins.ts";

/** The device's preferences as a map, shared by every store made on it, as windows share them. */
function deviceStorage(): ChatPinStorage {
  const kept = new Map<string, string>();
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
}

/** A folder's pins over `storage`, listing `listed` as its chats. */
function folder(storage: ChatPinStorage | null, listed: readonly string[]): HomeChatPins {
  const pins = new HomeChatPins(storage);
  pins.setListed(listed);
  return pins;
}

verifies("home.pinned-chats", () => {
  it("pins the most recently pinned chat first and unpins it again", () => {
    const pins = folder(deviceStorage(), ["triage", "digest"]);
    expect(pins.toggle("triage", { toast: false })).toBe("pinned");
    expect(pins.toggle("digest", { toast: false })).toBe("pinned");
    expect(pins.snapshot().pins).toEqual(["digest", "triage"]);
    expect(pins.toggle("digest", { toast: false })).toBe("unpinned");
    expect(pins.snapshot().pins).toEqual(["triage"]);
    expect(pins.isPinned("triage")).toBe(true);
  });

  it("keeps the three when a fourth is pinned, and says so in the list until the next pin", () => {
    const pins = folder(deviceStorage(), ["a", "b", "c", "d"]);
    for (const chat of ["a", "b", "c"]) pins.toggle(chat, { toast: false });
    expect(pins.toggle("d", { toast: false })).toBe("full");
    expect(pins.snapshot()).toEqual({ pins: ["c", "b", "a"], fullInList: true });
    pins.toggle("a", { toast: false });
    expect(pins.snapshot().fullInList).toBe(false);
  });

  it("says a full pin in a toast only, not in the list, while one pane shows the chat", () => {
    const pins = folder(deviceStorage(), ["a", "b", "c", "d"]);
    for (const chat of ["a", "b", "c"]) pins.toggle(chat, { toast: false });
    expect(pins.toggle("d", { toast: true })).toBe("full");
    expect(pins.snapshot().fullInList).toBe(false);
  });

  it("doesn't count a pin whose chat is deleted, so another chat takes its place", () => {
    const pins = folder(deviceStorage(), ["a", "b", "c", "d"]);
    for (const chat of ["a", "b", "c"]) pins.toggle(chat, { toast: false });
    pins.setListed(["b", "c", "d"]);
    expect(pins.toggle("d", { toast: false })).toBe("pinned");
  });

  it("keeps each folder's own 3, on one device and after a restart", () => {
    const device = deviceStorage();
    const support = folder(device, ["s1", "s2", "s3"]);
    for (const chat of ["s1", "s2", "s3"]) support.toggle(chat, { toast: false });
    const sales = folder(device, ["m1", "m2", "m3"]);
    for (const chat of ["m1", "m2", "m3"])
      expect(sales.toggle(chat, { toast: false })).toBe("pinned");
    const restarted = folder(device, ["s1", "s2", "s3"]);
    expect(
      pinnedFirst([{ id: "s1" }, { id: "s2" }, { id: "s3" }], restarted.snapshot().pins),
    ).toEqual({
      pinned: [{ id: "s3" }, { id: "s2" }, { id: "s1" }],
      others: [],
    });
  });

  it("leaves the pins another window kept in the meantime as they are", () => {
    const device = deviceStorage();
    const first = folder(device, ["a", "b"]);
    const second = folder(device, ["a", "b"]);
    first.toggle("a", { toast: false });
    second.toggle("b", { toast: false });
    expect(second.snapshot().pins).toEqual(["b", "a"]);
    const heard = vi.fn();
    first.subscribe(heard);
    first.reload();
    expect(first.snapshot().pins).toEqual(["b", "a"]);
    expect(heard).toHaveBeenCalledOnce();
  });

  it("keeps at most 30 pins on the device, dropping the oldest unlisted one", () => {
    const device = deviceStorage();
    const old = Array.from({ length: 30 }, (_, index) => `old-${index}`);
    const elsewhere = folder(device, old);
    old.forEach((chat, index) => {
      elsewhere.setListed(old.slice(index, index + 1));
      elsewhere.toggle(chat, { toast: false });
    });
    const here = folder(device, ["new"]);
    expect(here.toggle("new", { toast: false })).toBe("pinned");
    expect(here.snapshot().pins).toHaveLength(30);
    expect(here.snapshot().pins[0]).toBe("new");
    expect(here.snapshot().pins).not.toContain("old-0");
  });

  it("keeps the pins for this page when the device's storage refuses them", () => {
    const refusing: ChatPinStorage = {
      getItem: () => "not json",
      setItem: () => {
        throw new Error("Storage is full.");
      },
    };
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const pins = folder(refusing, ["a"]);
    expect(pins.toggle("a", { toast: false })).toBe("pinned");
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
    const memoryOnly = folder(null, ["a"]);
    memoryOnly.toggle("a", { toast: false });
    expect(memoryOnly.snapshot().pins).toEqual(["a"]);
  });
});
