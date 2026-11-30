// One worker process from its start to its end, and the parent's side of
// the protocol with it (ADR 2.2, HAL-19678). It starts with three env keys,
// no shell and exactly three pipes, says `ready`, takes one run, and is
// killed when that run ends. The parent checks the order of every frame:
// anything out of order, unknown or too long kills it.

import { type ChildProcess, type SpawnOptions, spawn } from "node:child_process";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  type WorkerRequest,
  type WorkerResultMessage,
  workerMessage,
} from "@halonicjs/adapter-toolscript-quickjs";
import { parse } from "@halonicjs/schema-kit";
import { encodeFrame, FrameReader } from "./worker-frames.ts";

/** How long a new worker has to say `ready`, and a ready one `started`, before the parent gives up on it. */
export const workerStartLimitMs = 10_000;

/**
 * The worker's own V8 heap in MiB. The isolate's memory is WASM memory of a
 * fixed size outside it (HAL-17780), so this only bounds the glue code; the
 * parent's watch bounds the whole process.
 */
export const workerHeapLimitMb = 64;

/** The worker's whole env: no token, no `HALONIC_*` and no `PAPERCLIP_*` key reaches it. */
export const workerEnv: Readonly<Record<string, string>> = {
  PATH: "/nonexistent",
  TZ: "UTC",
  LANG: "C.UTF-8",
};

/** Node's flags for a worker, then the entry file; no `--allow-*` flag ever. */
export function workerArgs(entry: URL): string[] {
  return [
    `--max-old-space-size=${workerHeapLimitMb}`,
    "--disallow-code-generation-from-strings",
    "--no-addons",
    fileURLToPath(entry),
  ];
}

/** Spawn options for a worker: plain pipes (never `ipc`, which carries handles) and no shell. */
export function workerSpawnOptions(entry: URL): SpawnOptions {
  return {
    cwd: dirname(fileURLToPath(entry)),
    env: { ...workerEnv },
    stdio: ["pipe", "pipe", "pipe"],
    shell: false,
    detached: false,
    windowsHide: true,
  };
}

/** Starts a worker process; tests count the starts. */
export type StartWorker = (command: string, args: string[], options: SpawnOptions) => ChildProcess;

/** Node's own `spawn`. */
export const startWorker: StartWorker = (command, args, options) =>
  spawn(command, args, { ...options, windowsHide: true });

/** Where and how a run's worker starts. */
export interface WorkerPlace {
  /** The worker's code: `worker-entry.ts`, or a test's stand-in. */
  readonly entry: URL;
  readonly startWorker: StartWorker;
  /** {@link workerStartLimitMs} outside tests. */
  readonly startLimitMs: number;
}

/** What the run a worker serves hears from it. */
export interface WorkerHandler {
  started(): void;
  result(message: WorkerResultMessage): void;
  /** A frame that breaks the protocol; the worker is killed already. */
  broken(): void;
  /** The process ended before its result. */
  gone(): void;
}

type WorkerState = "starting" | "idle" | "assigned" | "running" | "gone";

/**
 * One worker process. Read {@link ready} before {@link assign}. stderr is
 * read and dropped: nothing the worker writes there is kept or logged.
 */
export class WorkerProcess {
  /** `true` once the worker said `ready`; `false` when it ended or broke the protocol first. */
  readonly ready: Promise<boolean>;
  readonly #child: ChildProcess;
  readonly #reader = new FrameReader();
  readonly #startTimer: ReturnType<typeof setTimeout>;
  #state: WorkerState = "starting";
  #onReady: (ok: boolean) => void = () => undefined;
  #handler: WorkerHandler | undefined;

  constructor(place: WorkerPlace) {
    this.ready = new Promise((resolve) => {
      this.#onReady = resolve;
    });
    this.#child = place.startWorker(
      process.execPath,
      workerArgs(place.entry),
      workerSpawnOptions(place.entry),
    );
    this.#child.stdout?.on("data", this.#heard);
    this.#child.stderr?.resume();
    // The worker may be gone when the parent writes; its exit says so.
    this.#child.stdin?.on("error", () => undefined);
    this.#child.once("error", this.#ended);
    this.#child.once("exit", this.#ended);
    this.#startTimer = setTimeout(() => this.#broken(), place.startLimitMs);
    this.#startTimer.unref();
  }

  /** The process id, once the process started. */
  get pid(): number | undefined {
    return this.#child.pid;
  }

  /** Whether the worker may still take a run. */
  get usable(): boolean {
    return this.#state === "starting" || this.#state === "idle";
  }

  /** Lets the parent's event loop end while this worker waits as a spare. */
  unref(): void {
    this.#child.unref();
    for (const pipe of [this.#child.stdin, this.#child.stdout, this.#child.stderr]) {
      (pipe as { unref?: () => void } | null)?.unref?.();
    }
  }

  /** Holds the parent's event loop while this worker serves a run. */
  ref(): void {
    this.#child.ref();
    for (const pipe of [this.#child.stdin, this.#child.stdout, this.#child.stderr]) {
      (pipe as { ref?: () => void } | null)?.ref?.();
    }
  }

  /** Sends the one run, after `ready`; `handler` hears the rest. */
  assign(request: WorkerRequest, handler: WorkerHandler): void {
    if (this.#state !== "idle") {
      handler.gone();
      return;
    }
    this.#state = "assigned";
    this.#handler = handler;
    this.#child.stdin?.write(encodeFrame(request));
  }

  /** Ends the process at once, whatever it is doing. Safe to call twice. */
  kill(): void {
    this.#state = "gone";
    clearTimeout(this.#startTimer);
    this.#child.kill("SIGKILL");
  }

  readonly #heard = (chunk: Buffer): void => {
    let frames: unknown[];
    try {
      frames = this.#reader.push(chunk);
    } catch {
      this.#broken();
      return;
    }
    for (const frame of frames) {
      if (!this.#took(frame)) {
        this.#broken();
        return;
      }
    }
  };

  /** Whether `frame` is what the protocol allows now; passes it on if so. */
  #took(frame: unknown): boolean {
    const parsed = parse(workerMessage, frame);
    if (!parsed.ok) return false;
    const message = parsed.value;
    if (this.#state === "starting" && message.type === "ready") {
      this.#state = "idle";
      clearTimeout(this.#startTimer);
      this.#onReady(true);
      return true;
    }
    if (this.#state === "assigned" && message.type === "started") {
      this.#state = "running";
      this.#handler?.started();
      return true;
    }
    if (this.#state === "running" && message.type === "result") {
      const handler = this.#handler;
      this.kill();
      // A new object from the checked fields: nothing of the worker's is merged into the parent's.
      handler?.result({ type: "result", result: message.result });
      return true;
    }
    return false;
  }

  #broken(): void {
    if (this.#state === "gone") return;
    const handler = this.#handler;
    this.kill();
    this.#onReady(false);
    handler?.broken();
  }

  readonly #ended = (): void => {
    if (this.#state === "gone") return;
    const handler = this.#handler;
    this.kill();
    this.#onReady(false);
    handler?.gone();
  };
}

/**
 * Keeps one worker started ahead, so a run doesn't wait for Node to start
 * (HAL-19678, plan point 2). The spare holds no run, grant or code until
 * {@link take} hands it out, and it never serves a second run.
 */
export class WorkerSpare {
  readonly #place: WorkerPlace;
  #spare: WorkerProcess | undefined;

  constructor(place: WorkerPlace) {
    this.#place = place;
  }

  /** The waiting spare, or a new worker when it is gone; starts the next spare. */
  take(): WorkerProcess {
    const spare = this.#spare;
    const worker = spare?.usable === true ? spare : new WorkerProcess(this.#place);
    if (spare !== undefined && spare !== worker) spare.kill();
    worker.ref();
    this.#spare = new WorkerProcess(this.#place);
    this.#spare.unref();
    return worker;
  }
}
