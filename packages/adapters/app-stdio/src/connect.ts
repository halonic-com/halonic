import type { Readable, Writable } from "node:stream";
import type { CommandReply, EventEnvelope } from "@halonicjs/app";
import type { JsonValue } from "@halonicjs/schema-kit";
import { Emitter } from "@halonicjs/std";
import type { ErrorKind } from "@halonicjs/std/error-kind";
import { type ClientFrame, type ServerFrame, serverFrame } from "./frames.ts";
import { FrameWriter, readFrames } from "./lines.ts";
import { ProblemLog } from "./problem-log.ts";

/** Thrown for a call that can't be answered: the connection ended or failed, or the client was closed. */
export class AppConnectionClosed extends Error {
  override readonly name = "AppConnectionClosed";
  readonly kind: ErrorKind = "unavailable";
}

/** What {@link connectApp} needs. */
export interface ConnectAppOptions {
  /** Where the app's frames arrive, such as a child process's `stdout`. */
  readonly input: Readable;
  /** Where the client's frames go, such as a child process's `stdin`. */
  readonly output: Writable;
  /**
   * Receives the error of an event listener that threw; the other listeners
   * and the connection carry on. Without it the error is kept in `problems`.
   */
  readonly onListenerError?: (error: unknown) => void;
}

/** A client of an app served with `serveApp`, in another process or on the other end of a pipe. */
export interface AppClient {
  /**
   * Runs a command in the app.
   *
   * @throws AppConnectionClosed (as a rejection) when the connection ends or fails before the reply
   */
  call(command: string, args?: JsonValue): Promise<CommandReply>;
  /**
   * Receives every event of the app as an envelope. The first listener asks
   * the app for the stream and the last one to leave stops it.
   *
   * @returns a function that removes the listener again
   */
  subscribe(listener: (envelope: EventEnvelope) => void): () => void;
  /**
   * The newest 100 problems, oldest first: lines from the app this client
   * couldn't read, the app's refusals of this client's lines, a failed stream,
   * and listener errors when there is no `onListenerError`.
   */
  readonly problems: readonly string[];
  /** How many older problems were dropped from {@link problems}. */
  readonly droppedProblems: number;
  /** Ends the client's output; calls still waiting reject with {@link AppConnectionClosed}. */
  close(): void;
}

interface Pending {
  readonly resolve: (reply: CommandReply) => void;
  readonly reject: (error: Error) => void;
}

/**
 * Connects to an app served with `serveApp` over a byte stream. A failed
 * stream ends the connection, never the process: waiting calls reject and
 * nothing more is written.
 *
 * @example
 * const child = spawn(process.execPath, ["serve-app.ts"], { stdio: ["pipe", "pipe", "inherit"] });
 * const client = connectApp({ input: child.stdout, output: child.stdin });
 * client.subscribe((envelope) => console.log(envelope.event));
 * const reply = await client.call("workspace.save");
 */
export function connectApp(options: ConnectAppOptions): AppClient {
  const { input, output } = options;
  const pending = new Map<string, Pending>();
  const stream = new Emitter<{ envelope: EventEnvelope }>();
  const log = new ProblemLog();
  const onListenerError =
    options.onListenerError ??
    ((error: unknown) => log.add(`An event listener threw: ${String(error)}`));
  let listeners = 0;
  let nextId = 1;
  let closed = false;

  const fail = (reason: string) => {
    closed = true;
    for (const { reject } of pending.values()) {
      reject(new AppConnectionClosed(reason));
    }
    pending.clear();
  };
  const writer = new FrameWriter(output, (error) => {
    log.add(`Writing to the app failed: ${error.message}`);
    fail(`Writing to the app failed: ${error.message}`);
  });
  const send = (frame: ClientFrame) => !closed && writer.write(frame);

  const onFrame = (frame: ServerFrame) => {
    if (frame.kind === "event") {
      stream.emit("envelope", frame.envelope);
    } else if (frame.kind === "reply") {
      pending.get(frame.reply.id)?.resolve(frame.reply);
      pending.delete(frame.reply.id);
    } else {
      log.add(frame.reason);
    }
  };
  void readFrames(input, serverFrame, {
    onFrame,
    onUnreadable: (reason) => log.add(reason),
  }).then((error) => {
    if (error !== undefined) {
      log.add(`Reading from the app failed: ${error.message}`);
    }
    fail(error ? `Reading from the app failed: ${error.message}` : "The app's output ended.");
  });

  return {
    get problems() {
      return log.problems;
    },
    get droppedProblems() {
      return log.dropped;
    },
    call(command, args) {
      const id = String(nextId++);
      const message = args === undefined ? { id, command } : { id, command, args };
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        if (!send({ kind: "call", message })) {
          pending.delete(id);
          reject(new AppConnectionClosed("The connection to the app is closed."));
        }
      });
    },
    subscribe(listener) {
      listeners += 1;
      if (listeners === 1) {
        send({ kind: "subscribe" });
      }
      // A listener's error must not escape into the input's `data` event, where it would end the process.
      const off = stream.on("envelope", (envelope) => {
        try {
          listener(envelope);
        } catch (error) {
          onListenerError(error);
        }
      });
      let removed = false;
      return () => {
        if (removed) {
          return;
        }
        removed = true;
        off();
        listeners -= 1;
        if (listeners === 0) {
          send({ kind: "unsubscribe" });
        }
      };
    },
    close() {
      fail("The client closed the connection.");
      writer.end();
    },
  };
}
