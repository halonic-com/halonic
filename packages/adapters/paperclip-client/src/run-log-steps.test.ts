import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { RunLogSteps } from "./run-log-steps.ts";

const at = "2026-11-25T09:00:00.000Z";
const output = "acme-secret-output-line";

/** One log line as Paperclip stores it: an envelope around ACPX records. */
function line(...records: readonly object[]): string {
  const chunk = records.map((record) => JSON.stringify(record)).join("\n");
  return JSON.stringify({ ts: at, stream: "stdout", chunk, seq: 1 });
}

const call = (id: string, name: string, extra: object = {}) => ({
  type: "acpx.tool_call",
  tag: "tool_call",
  status: "pending",
  toolCallId: id,
  name,
  text: `${name} (pending)`,
  ...extra,
});
const update = (id: string, name: string, extra: object = {}) => ({
  type: "acpx.tool_call",
  tag: "tool_call_update",
  toolCallId: id,
  name,
  text: name,
  ...extra,
});
const thought = (text: string) => ({
  type: "acpx.text_delta",
  tag: "agent_thought_chunk",
  channel: "thought",
  text,
});

function readAll(...lines: readonly string[]): RunLogSteps {
  const reader = new RunLogSteps();
  reader.read(lines.join("\n"));
  return reader;
}

verifies("paperclip-client.run-steps", () => {
  describe("never output (Julian's rule 1)", () => {
    it("drops a completed record's text, and an update's text, before anything is kept", () => {
      const reader = readAll(
        line(call("c1", "Terminal"), update("c1", "pnpm test")),
        line(update("c1", "Terminal", { text: `tool call: ${output}` })),
        line(
          update("c1", "Terminal", {
            status: "completed",
            text: `tool call (completed): ${output}`,
          }),
        ),
        line(call("c2", "Edit"), update("c2", "Edit", { text: `tool call: diff ${output}` })),
      );
      expect(JSON.stringify(reader.steps())).not.toContain(output);
      expect(reader.steps()[0]).toEqual({
        kind: "command",
        at,
        state: "done",
        command: [{ text: "pnpm test" }],
      });
    });

    it("drops the agent's chat replies", () => {
      const reply = { type: "acpx.text_delta", channel: "output", text: output };
      expect(readAll(line(reply)).steps()).toEqual([]);
    });
  });

  describe("steps", () => {
    it("marks a running and a failed command", () => {
      const reader = readAll(
        line(call("c1", "Terminal"), update("c1", "pnpm lint")),
        line(update("c1", "Terminal", { status: "failed" })),
        line(call("c2", "Terminal"), update("c2", "pnpm test")),
      );
      expect(reader.steps().map((step) => "state" in step && step.state)).toEqual([
        "failed",
        "running",
      ]);
    });

    it("keeps only the newest unfinished call running", () => {
      const reader = readAll(
        line(call("c1", "Terminal"), update("c1", "pnpm lint")),
        line(call("c2", "Terminal"), update("c2", "pnpm test")),
      );
      expect(reader.steps().map((step) => "state" in step && step.state)).toEqual([
        "done",
        "running",
      ]);
    });

    it("shows a command the pass isn't sure about as a hidden command", () => {
      const reader = readAll(
        line(call("c1", "Terminal"), update("c1", `echo ${"a".repeat(20_001)}`)),
      );
      expect(reader.steps()).toEqual([{ kind: "hidden-command", at, state: "running" }]);
    });

    it("gives other tools a fixed label and merges repeats (Julian's rule 5)", () => {
      const reader = readAll(
        line(call("r1", "Read File"), update("r1", "Read …/acme/a.md")),
        line(call("r2", "Read File"), update("r2", "Read …/acme/b.md")),
        line(call("w1", "Preparing file…"), update("w1", "Write …/acme/c.md")),
        line(call("m1", "mcp__acme__github_pr_status")),
        line(call("m2", "mcp__acme__paperclip_task_get")),
        line(call("m3", "mcp__acme__paperclip_comment")),
        line(call("t1", "Task")),
        line(call("x1", "mcp__acme__weather")),
      );
      expect(
        reader.steps().map((step) => (step.kind === "tool" ? [step.label, step.count] : step.kind)),
      ).toEqual([
        ["read-file", 2],
        ["edited-file", 1],
        ["used-github", 1],
        ["read-task", 1],
        ["updated-task", 1],
        ["asked-helper", 1],
        ["used-tool", 1],
      ]);
      expect(JSON.stringify(reader.steps())).not.toContain("acme/a.md");
    });

    it("joins one turn's thinking and checks it like a command", () => {
      const key = `sk-ant-${"acme0123".repeat(4)}`;
      const reader = readAll(
        line(thought("Check the "), thought(`release with ${key}.`)),
        line(call("c1", "Terminal")),
        line(thought("Done.")),
      );
      const steps = reader.steps();
      expect(steps[0]).toEqual({
        kind: "thinking",
        at,
        text: [{ text: "Check the release with " }, { hidden: true }, { text: "." }],
      });
      expect(steps[2]).toEqual({ kind: "thinking", at, text: [{ text: "Done." }] });
    });

    it("drops a cut turn's last word, so a key crossing the cut shows none of its head", () => {
      const npmToken = `npm_${"Acme1234".repeat(5).slice(0, 36)}`;
      const filler = "word ".repeat(390);
      const reader = readAll(line(thought(`${filler}publish with ${npmToken} now`)));
      const shownText = JSON.stringify(reader.steps());
      expect(shownText).not.toContain("npm_");
      expect(shownText).toContain("publish with");
    });

    it("reads ACPX records only from stdout", () => {
      const reader = new RunLogSteps();
      const chunk = JSON.stringify(call("c1", "Terminal"));
      reader.read(JSON.stringify({ ts: at, stream: "stderr", chunk, seq: 1 }));
      expect(reader.steps()).toEqual([]);
    });

    it("says an agent that writes no ACPX records can't be read", () => {
      const other = new RunLogSteps();
      other.read(JSON.stringify({ ts: at, stream: "stdout", chunk: "plain output\n" }));
      expect(other.readable).toBe(false);
      expect(new RunLogSteps().readable).toBe(true);
    });
  });
});
