import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { commandWaitLimitMs, notingWaits } from "./command-waits.ts";

/** A call the test answers or refuses when it likes. */
interface HeldCall {
  command: string;
  args: Record<string, unknown> | undefined;
  answer: (value: unknown) => void;
  refuse: (error: unknown) => void;
}

/** A shell that holds every call but the notes, which it records and answers. */
function heldShell(noteAnswer: () => Promise<unknown> = async () => null) {
  const held: HeldCall[] = [];
  const notes: unknown[] = [];
  const ipc = {
    invoke(command: string, args?: Record<string, unknown>): Promise<unknown> {
      if (command === "command_wait_note") {
        notes.push(args);
        return noteAnswer();
      }
      return new Promise((answer, refuse) => {
        held.push({ command, args, answer, refuse });
      });
    },
  };
  return { ipc, held, notes };
}

verifies("services.command-wait-notes", () => {
  describe("notingWaits", () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it("notes a held call once at the limit, with its name only", async () => {
      const { ipc, held, notes } = heldShell();

      void notingWaits(ipc).invoke("engine_open", { folder: "/acme/notes" });
      await vi.advanceTimersByTimeAsync(commandWaitLimitMs - 1);
      expect(notes).toEqual([]);
      await vi.advanceTimersByTimeAsync(1);
      await vi.advanceTimersByTimeAsync(60_000);

      expect(notes).toEqual([{ command: "engine_open" }]);
      expect(held.map((call) => [call.command, call.args])).toEqual([
        ["engine_open", { folder: "/acme/notes" }],
      ]);
    });

    it("notes the answer with the time it took, and hands the answer on", async () => {
      const { ipc, held, notes } = heldShell();

      const call = notingWaits(ipc).invoke("engine_open");
      await vi.advanceTimersByTimeAsync(12_400);
      held[0]?.answer("opened");

      expect(await call).toBe("opened");
      expect(notes).toEqual([
        { command: "engine_open" },
        { command: "engine_open", answeredAfterMs: 12_400 },
      ]);
    });

    it("notes nothing for a call that answers within the limit", async () => {
      const { ipc, held, notes } = heldShell();

      const call = notingWaits(ipc).invoke("secret_get", { name: "openai" });
      await vi.advanceTimersByTimeAsync(commandWaitLimitMs - 100);
      held[0]?.answer("value");
      expect(await call).toBe("value");
      await vi.advanceTimersByTimeAsync(60_000);

      expect(notes).toEqual([]);
    });

    it("notes a refusal after the limit, and hands the refusal on", async () => {
      const { ipc, held, notes } = heldShell();

      const call = notingWaits(ipc).invoke("fs_read");
      const refused = expect(call).rejects.toBe("not_found");
      await vi.advanceTimersByTimeAsync(8_000);
      held[0]?.refuse("not_found");
      await refused;

      expect(notes).toEqual([
        { command: "fs_read" },
        { command: "fs_read", answeredAfterMs: 8_000 },
      ]);
    });

    it("notes neither its own note nor a name that isn't a command's", async () => {
      const { ipc, notes } = heldShell(() => new Promise(() => {}));
      const noting = notingWaits(ipc);

      void noting.invoke("command_wait_note", { command: "engine_open" });
      void noting.invoke("Not A Command");
      await vi.advanceTimersByTimeAsync(60_000);

      expect(notes).toEqual([{ command: "engine_open" }]);
    });

    it("warns in the console when the shell refuses a note", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const { ipc, held } = heldShell(() => Promise.reject("too_many"));

      const call = notingWaits(ipc).invoke("engine_open");
      await vi.advanceTimersByTimeAsync(commandWaitLimitMs);
      held[0]?.answer("opened");

      expect(await call).toBe("opened");
      expect(warn).toHaveBeenCalledWith(
        "The shell didn't note the wait on engine_open:",
        "too_many",
      );
    });

    it("keeps Tauri's other functions and values, also on a frozen object", () => {
      class Callbacks {
        readonly kind = "tauri";
        #next = 7;

        async invoke(): Promise<unknown> {
          return "answer";
        }

        transformCallback(): number {
          return this.#next;
        }
      }
      const noting = notingWaits(Object.freeze(new Callbacks()));

      expect(noting.transformCallback()).toBe(7);
      expect(noting.kind).toBe("tauri");
      expect("transformCallback" in noting).toBe(true);
      expect("unregisterCallback" in noting).toBe(false);
    });

    it("hands out the same function on every read", () => {
      const ipc = {
        invoke: async (): Promise<unknown> => "answer",
        listen: (): string => "first",
      };
      const noting = notingWaits(ipc);

      expect(noting.invoke).toBe(noting.invoke);
      expect(noting.listen).toBe(noting.listen);

      // A function Tauri replaces is read anew, not kept from the first read.
      ipc.listen = (): string => "second";
      expect(noting.listen()).toBe("second");
      expect(noting.listen).toBe(noting.listen);
    });
  });
});
