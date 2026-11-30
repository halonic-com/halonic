import type { Readable, Writable } from "node:stream";
import type { CommandMessage, CommandReply, EventEnvelope } from "@halonicjs/app";
import { type ClientFrame, clientFrame, type ServerFrame } from "./frames.ts";
import { FrameWriter, readFrames } from "./lines.ts";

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
  /** Where the app's frames go, such as `process.stdout`. Nothing else may write to it. */
  readonly output: Writable;
}

/** A running {@link serveApp}. */
export interface ServedConnection {
  /**
   * Settles when the connection is over: the client's input ended (with
   * `undefined`) or a stream failed (with its error, such as `EPIPE` after the
   * client's process exited). The event stream has stopped by then. It never
   * rejects.
   */
  readonly ended: Promise<Error | undefined>;
}

/**
 * Serves an app to one client over a byte stream, one JSON frame per line:
 * each `call` runs through `CommandBus.call` and is answered with a `reply`
 * (in the order the commands finish), and after `subscribe` every event goes
 * out as an `event` frame until `unsubscribe` or the connection ends. A line it
 * can't read is answered with a `refused` frame, so the client learns of it.
 * A failed stream ends the connection instead of the process; replies to
 * commands still running then are not written.
 *
 * @example
 * const scope = openWorkspace({ … });
 * const error = await serveApp({ app: scope, input: process.stdin, output: process.stdout }).ended;
 */
export function serveApp(options: ServeAppOptions): ServedConnection {
  const { app, input, output } = options;
  let unsubscribe: (() => void) | undefined;
  const stopStream = () => {
    unsubscribe?.();
    unsubscribe = undefined;
  };
  let finish: (error: Error | undefined) => void = () => {};
  const ended = new Promise<Error | undefined>((resolve) => {
    finish = (error) => {
      stopStream();
      resolve(error);
    };
  });
  const writer = new FrameWriter(output, (error) => finish(error));
  const send = (frame: ServerFrame) => writer.write(frame);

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

  void readFrames(input, clientFrame, {
    onFrame,
    onUnreadable: (reason) => send({ kind: "refused", reason }),
  }).then(finish);
  return { ended };
}
