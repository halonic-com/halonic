import type { Readable, Writable } from "node:stream";
import type { CommandReply, EventEnvelope } from "@halonicjs/app";
import type { JsonValue } from "@halonicjs/schema-kit";
import { Emitter } from "@halonicjs/std";
import { type ClientFrame, type ServerFrame, serverFrame } from "./frames.ts";
import { readFrames, writeFrame } from "./lines.ts";

/** Thrown for a call that can't be answered: the app's output ended, or the client was closed. */
export class AppConnectionClosed extends Error {
  override name = "AppConnectionClosed";
}

/** What {@link connectApp} needs. */
export interface ConnectAppOptions {
  /** Where the app's frames arrive, such as a child process's `stdout`. */
  readonly input: Readable;
  /** Where the client's frames go, such as a child process's `stdin`. */
  readonly output: Writable;
}

/** A client of an app served with `serveApp`, in another process or on the other end of a pipe. */
export interface AppClient {
  /**
   * Runs a command in the app.
   *
   * @throws AppConnectionClosed (as a rejection) when the connection ends before the reply
   */
  call(command: string, args?: JsonValue): Promise<CommandReply>;
  /**
   * Receives every event of the app as an envelope. The first listener asks
   * the app for the stream and the last one to leave stops it.
   *
   * @returns a function that removes the listener again
   */
  subscribe(listener: (envelope: EventEnvelope) => void): () => void;
  /** Lines from the app this client couldn't read, and the app's refusals of this client's lines. */
  readonly problems: readonly string[];
  /** Ends the client's output; calls still waiting reject with {@link AppConnectionClosed}. */
  close(): void;
}

interface Pending {
  readonly resolve: (reply: CommandReply) => void;
  readonly reject: (error: Error) => void;
}

/**
 * Connects to an app served with `serveApp` over a byte stream.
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
  const problems: string[] = [];
  let listeners = 0;
  let nextId = 1;
  let closed = false;
  const send = (frame: ClientFrame) => writeFrame(output, frame);

  const failPending = (reason: string) => {
    closed = true;
    for (const { reject } of pending.values()) {
      reject(new AppConnectionClosed(reason));
    }
    pending.clear();
  };

  const onFrame = (frame: ServerFrame) => {
    if (frame.kind === "event") {
      stream.emit("envelope", frame.envelope);
    } else if (frame.kind === "reply") {
      pending.get(frame.reply.id)?.resolve(frame.reply);
      pending.delete(frame.reply.id);
    } else {
      problems.push(frame.reason);
    }
  };
  void readFrames(input, serverFrame, {
    onFrame,
    onUnreadable: (reason) => problems.push(reason),
  }).then(() => failPending("The app's output ended before it answered."));

  return {
    problems,
    call(command, args) {
      if (closed) {
        return Promise.reject(new AppConnectionClosed("The connection to the app is closed."));
      }
      const id = String(nextId++);
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        send({
          kind: "call",
          message: args === undefined ? { id, command } : { id, command, args },
        });
      });
    },
    subscribe(listener) {
      listeners += 1;
      if (listeners === 1) {
        send({ kind: "subscribe" });
      }
      const off = stream.on("envelope", listener);
      let removed = false;
      return () => {
        if (removed) {
          return;
        }
        removed = true;
        off();
        listeners -= 1;
        if (listeners === 0 && !closed) {
          send({ kind: "unsubscribe" });
        }
      };
    },
    close() {
      failPending("The client closed the connection.");
      output.end();
    },
  };
}
