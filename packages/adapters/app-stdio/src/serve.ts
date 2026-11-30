import type { Readable, Writable } from "node:stream";
import type { CommandMessage, CommandReply, EventEnvelope } from "@halonicjs/app";
import { type ClientFrame, clientFrame, type ServerFrame } from "./frames.ts";
import { readFrames, writeFrame } from "./lines.ts";

/** The app's side of the boundary: a workspace scope's `commands` and `events` fit. */
export interface ServedApp {
  readonly commands: { call(message: CommandMessage): Promise<CommandReply> };
  readonly events: { subscribe(listener: (envelope: EventEnvelope) => void): () => void };
}

/** What {@link serveApp} needs. */
export interface ServeAppOptions {
  readonly app: ServedApp;
  /** Where the client's frames arrive, such as `process.stdin`. */
  readonly input: Readable;
  /** Where the app's frames go, such as `process.stdout`. */
  readonly output: Writable;
}

/** A running {@link serveApp}. */
export interface ServedConnection {
  /** Settles when the client's input ends; the event stream has stopped by then. */
  readonly ended: Promise<void>;
}

/**
 * Serves an app to one client over a byte stream, one JSON frame per line:
 * each `call` runs through `CommandBus.call` and is answered with a `reply`
 * (in the order the commands finish), and after `subscribe` every event goes
 * out as an `event` frame until `unsubscribe` or the input ends. A line it
 * can't read is answered with a `refused` frame, so the client learns of it.
 *
 * @example
 * const scope = openWorkspace({ … });
 * await serveApp({ app: scope, input: process.stdin, output: process.stdout }).ended;
 */
export function serveApp(options: ServeAppOptions): ServedConnection {
  const { app, input, output } = options;
  const send = (frame: ServerFrame) => writeFrame(output, frame);
  let unsubscribe: (() => void) | undefined;
  const stopStream = () => {
    unsubscribe?.();
    unsubscribe = undefined;
  };

  const onFrame = (frame: ClientFrame) => {
    if (frame.kind === "call") {
      // `call` never rejects: every failure is already a reply.
      void app.commands.call(frame.message).then((reply) => send({ kind: "reply", reply }));
      return;
    }
    if (frame.kind === "subscribe") {
      unsubscribe ??= app.events.subscribe((envelope) => send({ kind: "event", envelope }));
      return;
    }
    stopStream();
  };

  const reading = readFrames(input, clientFrame, {
    onFrame,
    onUnreadable: (reason) => send({ kind: "refused", reason }),
  });
  return { ended: reading.then(stopStream) };
}
