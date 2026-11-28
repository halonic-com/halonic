import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it, vi } from "vitest";
import { pinnedFirst, StoredChatPins } from "./chat-pins.ts";

/** A `localStorage` stand-in. */
function memory(): Pick<Storage, "getItem" | "setItem"> {
  const kept = new Map<string, string>();
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
  };
}

const chat = (conversation: string) => ({ source: "acme", conversation });

verifies("messenger.pinned-chats", () => {
  describe("StoredChatPins", () => {
    it("lists the most recently pinned chat first and keeps at most 3", () => {
      const pins = new StoredChatPins(memory());
      for (const id of ["a", "b", "c"]) expect(pins.pin(chat(id))).toBe("pinned");
      expect(pins.pin(chat("d"))).toBe("full");
      expect(pins.list().map((pin) => pin.conversation)).toEqual(["c", "b", "a"]);
    });

    it("unpins a chat and makes room for another", () => {
      const pins = new StoredChatPins(memory());
      for (const id of ["a", "b", "c"]) pins.pin(chat(id));
      pins.unpin(chat("b"));
      expect(pins.pin(chat("d"))).toBe("pinned");
      expect(pins.list().map((pin) => pin.conversation)).toEqual(["d", "c", "a"]);
    });

    it("keeps the pins on the device, where another window reads them", () => {
      const storage = memory();
      new StoredChatPins(storage).pin(chat("a"));
      expect(new StoredChatPins(storage).list()).toEqual([chat("a")]);
    });

    it("leaves the pins another window kept in the meantime", () => {
      const storage = memory();
      const here = new StoredChatPins(storage);
      here.pin(chat("a"));
      new StoredChatPins(storage).pin(chat("b"));
      here.pin(chat("c"));
      expect(here.list().map((pin) => pin.conversation)).toEqual(["c", "b", "a"]);
    });

    it("doesn't count a gone pin, and a new pin takes its place", () => {
      const pins = new StoredChatPins(memory());
      for (const id of ["gone", "a", "b"]) pins.pin(chat(id));
      const isGone = (pin: { readonly conversation: string }) => pin.conversation === "gone";
      expect(pins.pin(chat("c"), isGone)).toBe("pinned");
      expect(pins.list().map((pin) => pin.conversation)).toEqual(["c", "b", "a"]);
      expect(pins.pin(chat("d"), isGone)).toBe("full");
    });

    it("keeps 3 per shown account, and the hidden account's pins survive", () => {
      const pins = new StoredChatPins(memory());
      const bo = (conversation: string) => ({ source: "bo", conversation });
      for (const id of ["x", "y", "z"]) pins.pin(bo(id));
      const boHidden = (pin: { source: string }) => pin.source === "bo";
      for (const id of ["a", "b", "c"]) {
        expect(pins.pin(chat(id), undefined, boHidden)).toBe("pinned");
      }
      expect(pins.pin(chat("d"), undefined, boHidden)).toBe("full");
      const acmeHidden = (pin: { source: string }) => pin.source === "acme";
      expect(pins.pin(bo("w"), undefined, acmeHidden)).toBe("full");
      expect(pins.list()).toHaveLength(6);
    });

    it("past 30 pins on the device, drops the oldest hidden pin, never a shown one", () => {
      const pins = new StoredChatPins(memory());
      for (const id of ["a", "b"]) pins.pin(chat(id));
      const acmeShown = (pin: { source: string }) => pin.source !== "acme";
      // 28 other accounts, each pinning one chat while it is the shown one.
      for (let index = 0; index < 28; index++) {
        const source = `old-${index}`;
        pins.pin({ source, conversation: "x" }, undefined, (pin) => pin.source !== source);
      }
      expect(pins.pin(chat("c"), undefined, acmeShown)).toBe("pinned");

      const kept = pins.list();
      expect(kept).toHaveLength(30);
      expect(kept.filter((pin) => pin.source === "acme").map((pin) => pin.conversation)).toEqual([
        "c",
        "b",
        "a",
      ]);
      expect(kept.some((pin) => pin.source === "old-0")).toBe(false);
    });

    it("keeps the pins for this page when storage refuses them, and says so", () => {
      const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const pins = new StoredChatPins({
        getItem: () => {
          throw new Error("denied");
        },
        setItem: () => {
          throw new Error("denied");
        },
      });
      pins.pin(chat("a"));
      expect(pins.list()).toEqual([chat("a")]);
      expect(error).toHaveBeenCalled();
      error.mockRestore();
    });
  });

  describe("pinnedFirst", () => {
    it("puts the pinned rows first in pin order and keeps the others' order", () => {
      const row = (id: string) => ({ conversation: { source: "acme", id } });
      const rows = [row("a"), row("b"), row("c"), row("d")];
      const { pinned, others } = pinnedFirst(rows, [chat("c"), chat("a"), chat("gone")]);
      expect(pinned.map((each) => each.conversation.id)).toEqual(["c", "a"]);
      expect(others.map((each) => each.conversation.id)).toEqual(["b", "d"]);
    });
  });
});
