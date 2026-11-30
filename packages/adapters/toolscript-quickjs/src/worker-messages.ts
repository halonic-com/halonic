// What the parent and a run's worker say to each other over the only channel
// between them (ADR 2.2): frames over a Node worker process's stdin and
// stdout (HAL-19678), or a Web Worker's `postMessage`. A Node worker says
// `ready` once it has started; the parent sends one `run`; the worker
// answers `started`, then one `result`. Only plain
// data crosses, every shape is strict, so a key the protocol doesn't name
// (a run id or a grant from the worker) breaks it, and the parent measures
// and checks what comes back itself instead of trusting the worker (S16).

import {
  type ToolScriptData,
  type ToolScriptIsolateResult,
  type ToolScriptLimits,
  toolScriptMessageCharacters,
  toolScriptReasons,
} from "@halonicjs/ports";
import { parse, s } from "@halonicjs/schema-kit";

/** The one message the parent sends a run's worker. */
export interface WorkerRequest {
  readonly type: "run";
  readonly runId: string;
  readonly code: string;
  /** `ctx.input` as JSON text, already checked to be plain data within `limits.inputBytes`. */
  readonly input: string;
  readonly limits: ToolScriptLimits;
}

/** The worker process has started and waits for its one run. */
export const readyMessage = { type: "ready" } as const;

/** The worker has the request and starts the run: the parent's timers start now. */
export const startedMessage = { type: "started" } as const;

/** The result message: the worker's `ToolScriptIsolateResult` as JSON text. */
export interface WorkerResultMessage {
  readonly type: "result";
  readonly result: string;
}

/** Everything a worker may say, each shape strict. */
export const workerMessage = s.discriminatedUnion("type", [
  s.object({ type: s.literal("ready") }).strict(),
  s.object({ type: s.literal("started") }).strict(),
  s.object({ type: s.literal("result"), result: s.string() }).strict(),
]);

/** What the worker accepts from the parent, strict as well. */
export const workerRequest = s
  .object({
    type: s.literal("run"),
    runId: s.string(),
    code: s.string(),
    input: s.string(),
    limits: s.object({}).passthrough(),
  })
  .strict();

const plainData = s.json();

const logLines = (limits: ToolScriptLimits) =>
  s.array(s.string().max(limits.logLineCharacters)).max(limits.logLines);

const resultShape = (limits: ToolScriptLimits) =>
  s.discriminatedUnion("ok", [
    s.object({ ok: s.literal(true), output: plainData, log: logLines(limits) }).strict(),
    s
      .object({
        ok: s.literal(false),
        reason: s.enum(toolScriptReasons),
        message: s.string().max(toolScriptMessageCharacters).optional(),
        log: logLines(limits),
      })
      .strict(),
  ]);

/**
 * The result a worker's message stands for, checked by the parent: plain
 * data no larger than `limits.outputBytes` as UTF-8 JSON, measured here, or
 * a listed reason with a short message. Anything else is `toolscript.failed`.
 * The limits reported are the parent's own, never the worker's.
 */
export function checkedResult(
  message: WorkerResultMessage,
  limits: ToolScriptLimits,
): ToolScriptIsolateResult {
  // The longest a well-formed result can be, so a huge text is refused before it's parsed.
  if (message.result.length > resultCharactersAtMost(limits)) return failed(limits);
  const parsed = parsedJson(message.result);
  if (!parse(resultShape(limits), parsed).ok) return failed(limits);
  // Checked above; read from `parsed` itself, since the checked copy would assign an own
  // `__proto__` key instead of keeping it as data.
  const result = parsed as WorkerResult;
  if (!result.ok) {
    return {
      ok: false,
      reason: result.reason,
      ...(result.message === undefined ? {} : { message: result.message }),
      log: result.log,
      limits,
    };
  }
  if (utf8Bytes(JSON.stringify(result.output)) > limits.outputBytes) {
    return { ok: false, reason: "limit.output", log: result.log, limits };
  }
  return { ok: true, output: result.output, log: result.log, limits };
}

/** A run that failed for a reason of the parent's own, with no log. */
export function failedRun(
  reason:
    | "toolscript.failed"
    | "toolscript.cancelled"
    | "limit.cpu"
    | "limit.wall-clock"
    | "limit.memory",
  limits: ToolScriptLimits,
  message?: string,
): ToolScriptIsolateResult {
  return { ok: false, reason, ...(message === undefined ? {} : { message }), log: [], limits };
}

type WorkerResult =
  | { ok: true; output: ToolScriptData; log: string[] }
  | {
      ok: false;
      reason: (typeof toolScriptReasons)[number];
      message?: string;
      log: string[];
    };

function failed(limits: ToolScriptLimits): ToolScriptIsolateResult {
  return failedRun("toolscript.failed", limits);
}

/**
 * Generous on purpose: JSON may escape each log character as up to six
 * (`\uXXXX`), and 4 KiB covers the fields and a message.
 */
function resultCharactersAtMost(limits: ToolScriptLimits): number {
  return limits.outputBytes * 6 + limits.logLines * (limits.logLineCharacters * 6 + 4) + 4096;
}

function parsedJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** The size of `text` as UTF-8. */
export function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).length;
}
