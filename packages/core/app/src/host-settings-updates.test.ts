import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it, vi } from "vitest";
import { HostSettings, hostSetting } from "./host-settings.ts";
import { TestHostSettingsStore } from "./testing/test-host-settings-store.ts";

const turnLimit = hostSetting(
  "assistant.turn-limit",
  16,
  (value): value is number =>
    typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 64,
);
const connectorTools = hostSetting(
  "assistant.connector-tools",
  true,
  (value): value is boolean => typeof value === "boolean",
);

/** A loaded `HostSettings` with an `onUpdate` and an `onChange` listener, and the CLI's store. */
async function listened() {
  const store = new TestHostSettingsStore();
  const elsewhere = new TestHostSettingsStore(store);
  const settings = new HostSettings(store);
  await settings.load();
  const updated = vi.fn();
  const changed = vi.fn();
  settings.onUpdate(updated);
  settings.onChange(changed);
  return { store, elsewhere, settings, updated, changed };
}

/** Waits until queued saves and re-reads have run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

verifies("app.host-settings-updates", () => {
  describe("onUpdate", () => {
    it("reports its own save once saved, and onChange still doesn't", async () => {
      const { settings, updated, changed } = await listened();
      let seen: number | undefined;
      settings.onUpdate(() => {
        seen = settings.get(turnLimit);
      });
      await settings.set(turnLimit, 20);
      await settle();
      expect(seen).toBe(20);
      expect(updated).toHaveBeenCalledExactlyOnceWith(["assistant.turn-limit"]);
      expect(changed).not.toHaveBeenCalled();
    });

    it("reports its own reset of a saved value", async () => {
      const { settings, updated } = await listened();
      await settings.set(turnLimit, 20);
      updated.mockClear();
      await settings.reset(turnLimit);
      await settle();
      expect(updated).toHaveBeenCalledExactlyOnceWith(["assistant.turn-limit"]);
    });

    it("reports nothing for the same value saved again, or a reset with nothing saved", async () => {
      const { settings, updated } = await listened();
      await settings.set(turnLimit, 20);
      updated.mockClear();
      await settings.set(turnLimit, 20);
      await settings.reset(connectorTools);
      await settle();
      expect(updated).not.toHaveBeenCalled();
    });

    it("reports nothing when the store refuses the save or the removal", async () => {
      const { store, settings, updated } = await listened();
      await settings.set(turnLimit, 20);
      updated.mockClear();
      store.saveError = new Error("read-only profile");
      await expect(settings.set(turnLimit, 24)).rejects.toThrow("read-only profile");
      await expect(settings.reset(turnLimit)).rejects.toThrow("read-only profile");
      await settle();
      expect(updated).not.toHaveBeenCalled();
    });

    it("reports a change made elsewhere, as onChange does", async () => {
      const { elsewhere, updated, changed } = await listened();
      await elsewhere.set("assistant.connector-tools", false);
      await settle();
      expect(updated).toHaveBeenCalledExactlyOnceWith(["assistant.connector-tools"]);
      expect(changed).toHaveBeenCalledExactlyOnceWith(["assistant.connector-tools"]);
    });

    it("tells the other listeners when one throws, and none after it is stopped", async () => {
      const { settings, updated } = await listened();
      const stopped = vi.fn();
      settings.onUpdate(() => {
        throw new Error("a broken section");
      });
      settings.onUpdate(stopped)();
      await settings.set(turnLimit, 20);
      expect(updated).toHaveBeenCalledOnce();
      expect(stopped).not.toHaveBeenCalled();
    });
  });
});
