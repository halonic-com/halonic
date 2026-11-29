import type {
  TeamRunCommandPart,
  TeamRunStep,
  TeamRunStepState,
  TeamRunToolLabel,
} from "@halonicjs/ports";
import { asRecord, type JsonRecord, text } from "./json.ts";
import { shownParts, shownThinkingCap } from "./run-step-text.ts";

/**
 * How many characters of one turn's thinking are kept while it arrives:
 * enough to show the capped paragraph, so a long turn doesn't grow memory.
 */
const keptThinking = shownThinkingCap + 1;

/** A tool call, as far as the log has told: never its output or arguments. */
interface CallEntry {
  type: "call";
  at: string;
  /** The tool's kind from its first record, such as `Terminal` or `Read File`. */
  kind: string;
  /** The checked command, for a terminal call; `undefined` when the check wasn't sure. */
  command?: readonly TeamRunCommandPart[] | undefined;
  /** What the call worked on, such as `Read …` or `Edit …`: only its first word is kept. */
  verb?: string;
  state: TeamRunStepState;
}

/** One turn of shared thinking, joined from its pieces. */
interface ThinkingEntry {
  type: "thinking";
  at: string;
  text: string;
  /** Whether the turn went on past `keptThinking`, so its last word may be a cut-off value. */
  cut?: boolean;
}

type Entry = CallEntry | ThinkingEntry;

/**
 * Reads a Paperclip run log, piece by piece as it grows, into the run's
 * steps (requirement `paperclip-client.run-steps`). Only ACPX records count.
 * A call's `completed` record ends the step and its text, which holds the
 * output, is dropped at once, as is every `text` of a call's update except a
 * terminal's command, which is checked before it's kept (Julian's rules 1–3).
 * The agent's replies (`channel: "output"`) are already in the chat and are
 * dropped too. Nothing here is written anywhere: it lives as long as the reader.
 */
export class RunLogSteps {
  readonly #entries: Entry[] = [];
  readonly #calls = new Map<string, CallEntry>();
  #thinking: ThinkingEntry | undefined;
  #sawAcpx = false;
  #sawOther = false;

  /** Reads `content`, the `content` of one log answer: whole envelope lines only. */
  read(content: string): void {
    for (const line of content.split("\n")) {
      const envelope = parseObject(line);
      const chunk = envelope === undefined ? undefined : text(envelope, "chunk");
      // ACPX writes its records to stdout; a stderr line shaped like one isn't a step.
      if (envelope === undefined || chunk === undefined) continue;
      if (text(envelope, "stream") !== "stdout") continue;
      const at = text(envelope, "ts") ?? "";
      for (const recordLine of chunk.split("\n")) this.#readRecord(recordLine, at);
    }
  }

  /** False once the log holds output but no ACPX record: an agent that runs another way. */
  get readable(): boolean {
    return this.#sawAcpx || !this.#sawOther;
  }

  /** Every step so far, oldest first, with repeats of one tool label merged. */
  steps(): TeamRunStep[] {
    const steps: TeamRunStep[] = [];
    // Only the newest call still going counts as running: an older one whose
    // end never reached the log (an interrupted command) has ended all the same.
    const running = this.#entries.findLast(
      (entry) => entry.type === "call" && entry.state === "running",
    );
    for (const entry of this.#entries) {
      const ended = entry.type === "call" && entry.state === "running" && entry !== running;
      const shown: Entry = ended ? { ...entry, state: "done" } : entry;
      const step = shown.type === "thinking" ? thinkingStep(shown) : callStep(shown);
      if (step === undefined) continue;
      const last = steps.at(-1);
      if (step.kind === "tool" && last?.kind === "tool" && last.label === step.label) {
        steps[steps.length - 1] = { ...step, at: last.at, count: last.count + 1 };
      } else {
        steps.push(step);
      }
    }
    return steps;
  }

  #readRecord(line: string, at: string): void {
    if (line.trim() === "") return;
    const record = parseObject(line);
    const type = record === undefined ? undefined : text(record, "type");
    if (record === undefined || type === undefined || !type.startsWith("acpx.")) {
      this.#sawOther = true;
      return;
    }
    this.#sawAcpx = true;
    if (type === "acpx.text_delta") this.#readText(record, at);
    else if (type === "acpx.tool_call") this.#readCall(record, at);
    else this.#thinking = undefined;
  }

  #readText(record: JsonRecord, at: string): void {
    if (text(record, "channel") !== "thought") {
      this.#thinking = undefined;
      return;
    }
    const piece = text(record, "text") ?? "";
    if (this.#thinking === undefined) {
      this.#thinking = { type: "thinking", at, text: "" };
      this.#entries.push(this.#thinking);
    }
    const joined = this.#thinking.text + piece;
    if (joined.length > keptThinking) this.#thinking.cut = true;
    this.#thinking.text = joined.slice(0, keptThinking);
  }

  #readCall(record: JsonRecord, at: string): void {
    this.#thinking = undefined;
    const id = text(record, "toolCallId");
    const name = text(record, "name") ?? "";
    if (id === undefined) return;
    let call = this.#calls.get(id);
    if (call === undefined) {
      call = { type: "call", at, kind: name, state: "running" };
      this.#calls.set(id, call);
      this.#entries.push(call);
    }
    const status = text(record, "status");
    if (status === "completed") call.state = "done";
    else if (status === "failed") call.state = "failed";
    else if (name !== "" && name !== call.kind) noteTarget(call, name);
  }
}

/** Keeps what a call's update names: a terminal's command, checked, or another tool's verb. */
function noteTarget(call: CallEntry, name: string): void {
  if (call.kind === "Terminal") call.command = shownParts(name);
  else call.verb = name.split(/\s/, 1)[0] ?? "";
}

function callStep(call: CallEntry): TeamRunStep {
  if (call.kind === "Terminal") {
    if (call.command === undefined)
      return { kind: "hidden-command", at: call.at, state: call.state };
    return { kind: "command", at: call.at, state: call.state, command: call.command };
  }
  return { kind: "tool", at: call.at, state: call.state, label: toolLabel(call), count: 1 };
}

function thinkingStep(entry: ThinkingEntry): TeamRunStep | undefined {
  // A key crossing the cut keeps only its head, which no shared rule
  // recognises any more, so a cut turn loses its last word before the check.
  const kept = entry.cut === true ? entry.text.slice(0, lastSpaceAt(entry.text)) : entry.text;
  const parts = shownParts(kept.trim(), shownThinkingCap);
  if (parts === undefined || parts.length === 0) return undefined;
  return { kind: "thinking", at: entry.at, text: parts };
}

/** Where the last word of `text` starts after its whitespace, or 0 when it is one word. */
function lastSpaceAt(text: string): number {
  const match = /\s\S*$/.exec(text);
  return match === null ? 0 : match.index;
}

/** Tools by the first word of what they worked on, or of their kind. */
const labelsByVerb: Readonly<Record<string, TeamRunToolLabel>> = {
  Read: "read-file",
  Write: "edited-file",
  Edit: "edited-file",
  MultiEdit: "edited-file",
  NotebookEdit: "edited-file",
  Grep: "searched-files",
  Glob: "searched-files",
  Find: "searched-files",
  Search: "searched-files",
  Task: "asked-helper",
  Agent: "asked-helper",
};

/** Paperclip and GitHub tools by a word in their MCP name. */
const labelsByToolWord: readonly (readonly [RegExp, TeamRunToolLabel])[] = [
  [/github|_pr_|pull.?request/i, "used-github"],
  [/task_get|get_issue|issue_context|list_my_issues|read_document/i, "read-task"],
  [/comment|finish_run|set_next_step|create_task|set_task|update/i, "updated-task"],
];

/** A tool's fixed label (Julian's rule 5): from our own table, never from its arguments. */
function toolLabel(call: CallEntry): TeamRunToolLabel {
  const verb = call.verb ?? call.kind.split(/\s/, 1)[0] ?? "";
  const byVerb = labelsByVerb[verb] ?? labelsByVerb[call.kind.split(/\s/, 1)[0] ?? ""];
  if (byVerb !== undefined) return byVerb;
  if (call.kind === "Preparing file…") return "edited-file";
  for (const [word, label] of labelsByToolWord) if (word.test(call.kind)) return label;
  return "used-tool";
}

function parseObject(line: string): JsonRecord | undefined {
  if (!line.startsWith("{")) return undefined;
  try {
    return asRecord(JSON.parse(line));
  } catch {
    return undefined;
  }
}
