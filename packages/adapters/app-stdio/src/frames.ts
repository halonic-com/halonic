import { commandMessage, commandReply, eventEnvelope } from "@halonicjs/app";
import { type Infer, s } from "@halonicjs/schema-kit";

// One JSON object per line in each direction. The frames only wrap the app
// boundary's own messages (`spec/app.schema.json` of `@halonicjs/app`), so
// this transport adds no data shape of its own beyond the wrapper and a
// refusal for a line it couldn't read.

/** What a client sends: a command to run, or asking for the event stream and stopping it. */
export const clientFrame = s.discriminatedUnion("kind", [
  s.object({ kind: s.literal("call"), message: commandMessage }).strict(),
  s.object({ kind: s.literal("subscribe") }).strict(),
  s.object({ kind: s.literal("unsubscribe") }).strict(),
]);

/** What the app sends back: a command's reply, an event, or why a line from the client was refused. */
export const serverFrame = s.discriminatedUnion("kind", [
  s.object({ kind: s.literal("reply"), reply: commandReply }).strict(),
  s.object({ kind: s.literal("event"), envelope: eventEnvelope }).strict(),
  s.object({ kind: s.literal("refused"), reason: s.string() }).strict(),
]);

/** A frame a client sends. */
export type ClientFrame = Infer<typeof clientFrame>;
/** A frame the app sends. */
export type ServerFrame = Infer<typeof serverFrame>;
