import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { company, testKey } from "./acme-data.test-helper.ts";
import { FakePaperclip } from "./fake-paperclip.test-helper.ts";
import { PaperclipReader } from "./reader.ts";
import { PaperclipTaskList } from "./task-list.ts";
import { PaperclipTransport } from "./transport.ts";

const tasksPath = `/api/companies/${company}/issues`;
const limitMs = 30_000;

let paperclip: FakePaperclip;
/** How many requests went out, answered or not. */
let sent: number;
/** Whether the next request stalls: no answer ever comes, as on a dead connection. */
let stalls: boolean;
/** Whether a stalled request ignores the abort, as a `fetch` without signal support would. */
let ignoresAbort: boolean;
/** The signal each request was sent with. */
let signals: (AbortSignal | null | undefined)[];

/** A request that never answers; it fails when aborted, as the platform's `fetch` does. */
function stalled(init: RequestInit | undefined): Promise<Response> {
  return new Promise<Response>((_resolve, reject) => {
    if (ignoresAbort) return;
    init?.signal?.addEventListener("abort", () =>
      reject(new DOMException("The operation was aborted.", "AbortError")),
    );
  });
}

function transport(): PaperclipTransport {
  return new PaperclipTransport({
    address: paperclip.address,
    key: testKey,
    fetch: (input, init) => {
      sent += 1;
      signals.push(init?.signal);
      if (stalls) {
        stalls = false;
        return stalled(init);
      }
      return paperclip.fetch(input, init);
    },
  });
}

function taskList(): PaperclipTaskList {
  return new PaperclipTaskList(new PaperclipReader(transport(), () => new Date()), company);
}

beforeEach(() => {
  vi.useFakeTimers();
  sent = 0;
  stalls = false;
  ignoresAbort = false;
  signals = [];
  paperclip = new FakePaperclip().on("GET", tasksPath, {
    body: [{ id: "i0000000-0000-4000-8000-000000000101", status: "todo" }],
  });
});

afterEach(() => {
  vi.useRealTimers();
});

verifies("paperclip-client.read-time-limit", () => {
  describe("a read's time limit", () => {
    it("fails a task-list read that never answers as offline, and the next read asks again", async () => {
      const list = taskList();
      stalls = true;
      const first = list.read();
      const failed = expect(first).rejects.toMatchObject({ reason: "offline" });

      await vi.advanceTimersByTimeAsync(limitMs - 1);
      expect(signals[0]?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await failed;
      expect(signals[0]?.aborted).toBe(true);

      const second = await list.read();
      expect(sent).toBe(2);
      expect(second).toHaveLength(1);
      expect(vi.getTimerCount()).toBe(0);
    });

    it("answers offline even when the fetch ignores the abort", async () => {
      ignoresAbort = true;
      stalls = true;
      const answer = transport().send("listTasks", { path: { company } });

      await vi.advanceTimersByTimeAsync(limitMs);

      await expect(answer).resolves.toEqual({ kind: "failed", failure: "offline" });
    });

    it("answers offline when the answer comes but its body never ends", async () => {
      paperclip.on("GET", tasksPath, { body: new ReadableStream<Uint8Array>() });
      const answer = transport().send("listTasks", { path: { company } });

      await vi.advanceTimersByTimeAsync(limitMs);

      await expect(answer).resolves.toEqual({ kind: "failed", failure: "offline" });
    });

    it("sets no limit on a write", async () => {
      paperclip.on("POST", "/api/issues/i0000000-0000-4000-8000-000000000101/comments", {
        body: { id: "c1" },
      });
      await transport().send("commentOnChat", {
        path: { task: "i0000000-0000-4000-8000-000000000101" },
        body: { body: "Hi" },
      });

      expect(signals).toEqual([undefined]);
      expect(vi.getTimerCount()).toBe(0);
    });
  });
});
