import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { company } from "./acme-data.test-helper.ts";
import { FakePaperclip } from "./fake-paperclip.test-helper.ts";
import { heldRunsLimit, logReadBytes } from "./run-log-reads.ts";
import { connectRuns } from "./team-runs-fixtures.test-helper.ts";

const at = "2026-11-25T09:00:00.000Z";
const output = "acme-secret-output-line";
const source = "paperclip:acme";
/** A made-up run UUID ending in `tail`, as Paperclip's run IDs are UUIDs. */
const uuid = (tail: string) => `00000000-0000-4000-8000-${tail.padStart(12, "0")}`;
const runId = (tail: string) => `paperclip:acme:run:${uuid(tail)}`;

/** One stored log line around ACPX records, with its line break. */
function logLine(...records: readonly object[]): string {
  const chunk = records.map((record) => JSON.stringify(record)).join("\n");
  return `${JSON.stringify({ ts: at, stream: "stdout", chunk, seq: 1 })}\n`;
}

const commandLines =
  logLine({ type: "acpx.tool_call", tag: "tool_call", toolCallId: "c1", name: "Terminal" }) +
  logLine({
    type: "acpx.tool_call",
    tag: "tool_call_update",
    toolCallId: "c1",
    name: "pnpm test",
  }) +
  logLine({
    type: "acpx.tool_call",
    tag: "tool_call_update",
    toolCallId: "c1",
    name: "Terminal",
    status: "completed",
    text: `tool call (completed): ${output}`,
  });

/** A Paperclip with run `id` in `owner`'s company and `log` as its whole log. */
function serveLog(
  paperclip: FakePaperclip,
  tail: string,
  log: string,
  owner = company,
): FakePaperclip {
  const id = uuid(tail);
  const bytes = new TextEncoder().encode(log);
  return paperclip
    .on("GET", `/api/heartbeat-runs/${id}`, { body: { id, companyId: owner, agentId: "a1" } })
    .on("GET", `/api/heartbeat-runs/${id}/log`, ({ query }) => {
      const offset = Number(query.get("offset"));
      const limit = Number(query.get("limitBytes"));
      const content = new TextDecoder().decode(bytes.slice(offset, offset + limit));
      return { body: { runId: id, store: "local_file", logRef: "acme.ndjson", content } };
    });
}

verifies("paperclip-client.run-steps", () => {
  describe("reading a run's steps", () => {
    it("reads the company's run once, then its log on from where it stopped", async () => {
      const paperclip = serveLog(new FakePaperclip(), "1", commandLines);
      const status = connectRuns(paperclip);
      const first = await status.runSteps({ source, run: runId("1") });
      expect(first).toMatchObject({ readable: true, total: 1 });
      expect(first?.steps).toEqual([
        { kind: "command", at, state: "done", command: [{ text: "pnpm test" }] },
      ]);
      expect(JSON.stringify(first)).not.toContain(output);
      await status.runSteps({ source, run: runId("1") });
      const reads = paperclip.seen.filter((request) => request.path.endsWith("/log"));
      expect(paperclip.seen.filter((request) => request.path.endsWith(uuid("1")))).toHaveLength(1);
      expect(reads.map((request) => request.query.get("offset"))).toEqual([
        "0",
        String(new TextEncoder().encode(commandLines).length),
      ]);
      expect(
        reads.every((request) => request.query.get("limitBytes") === String(logReadBytes)),
      ).toBe(true);
    });

    it("lets two reads of one run at once take turns, so no step shows twice", async () => {
      const paperclip = serveLog(new FakePaperclip(), "1", commandLines);
      const status = connectRuns(paperclip);
      const [first, second] = await Promise.all([
        status.runSteps({ source, run: runId("1") }),
        status.runSteps({ source, run: runId("1") }),
      ]);
      expect(first?.total).toBe(1);
      expect(second?.total).toBe(1);
      const offsets = paperclip.seen
        .filter((request) => request.path.endsWith("/log"))
        .map((request) => request.query.get("offset"));
      expect(offsets).toEqual(["0", String(new TextEncoder().encode(commandLines).length)]);
    });

    it("doesn't read another company's run's log, or another connection's run", async () => {
      const paperclip = serveLog(new FakePaperclip(), "2", commandLines, "other-company");
      const status = connectRuns(paperclip);
      expect(await status.runSteps({ source, run: runId("2") })).toBeUndefined();
      expect(await status.runSteps({ source: "paperclip:else", run: runId("2") })).toBeUndefined();
      expect(await status.runSteps({ source, run: "paperclip:acme:run:../x" })).toBeUndefined();
      expect(await status.runSteps({ source, run: runId("404") })).toBeUndefined();
      expect(paperclip.seen.some((request) => request.path.endsWith("/log"))).toBe(false);
    });

    it("reads a line cut off at a read's end again, whole, at the next read", async () => {
      const half = commandLines.length - 20;
      let log = commandLines.slice(0, half);
      const paperclip = new FakePaperclip()
        .on("GET", `/api/heartbeat-runs/${uuid("3")}`, { body: { companyId: company } })
        .on("GET", `/api/heartbeat-runs/${uuid("3")}/log`, ({ query }) => ({
          body: { content: log.slice(Number(query.get("offset"))) },
        }));
      const status = connectRuns(paperclip);
      const early = await status.runSteps({ source, run: runId("3") });
      expect(early?.steps).toEqual([
        { kind: "command", at, state: "running", command: [{ text: "pnpm test" }] },
      ]);
      log = commandLines;
      const later = await status.runSteps({ source, run: runId("3") });
      expect(later?.steps[0]).toMatchObject({ state: "done" });
    });

    it("carries only the newest steps up to the limit, with the total", async () => {
      let log = "";
      for (let index = 0; index < 5; index += 1) {
        log += logLine({
          type: "acpx.tool_call",
          tag: "tool_call",
          toolCallId: `c${index}`,
          name: "Terminal",
        });
        log += logLine({
          type: "acpx.tool_call",
          tag: "tool_call_update",
          toolCallId: `c${index}`,
          name: `echo ${index}`,
        });
      }
      const status = connectRuns(serveLog(new FakePaperclip(), "4", log));
      const answer = await status.runSteps({ source, run: runId("4"), limit: 2 });
      expect(answer?.total).toBe(5);
      expect(answer?.steps.map((step) => step.kind === "command" && step.command[0]?.text)).toEqual(
        ["echo 3", "echo 4"],
      );
    });

    it(`holds at most ${heldRunsLimit} runs, and reads a dropped one again from the start`, async () => {
      const paperclip = new FakePaperclip();
      for (let index = 0; index <= heldRunsLimit; index += 1)
        serveLog(paperclip, `${index + 10}`, commandLines);
      const status = connectRuns(paperclip);
      for (let index = 0; index <= heldRunsLimit; index += 1) {
        await status.runSteps({ source, run: runId(`${index + 10}`) });
      }
      await status.runSteps({ source, run: runId("10") });
      const runReads = paperclip.seen.filter(
        (request) => request.path === `/api/heartbeat-runs/${uuid("10")}`,
      );
      expect(runReads).toHaveLength(2);
    });
  });
});
