import {
  listedToolFingerprintPattern,
  maxWaitingTools,
  type WaitingVersion,
} from "@halonicjs/ports";
import { s } from "@halonicjs/schema-kit";
import { portSchema } from "../server/port-schema.ts";

const text = s.string().min(1);

/** One source of one workspace: the workspace by its path, as the approvals key it. */
export const sourceBody = s.object({ location: text, source: text }).strict();

/** One listed tool of a source, by the name its server listed it under. */
export const keyBody = s.object({ location: text, source: text, name: text }).strict();

/**
 * An approval to save. Only its key is checked here: the store checks the
 * rest with `approvalFrom` before it writes, so it never writes one it
 * couldn't read back, and the route answers 400 for one it refuses.
 */
export const approveBody = s
  .object({
    approval: s.object({ location: text, source: text, name: text }).passthrough(),
  })
  .strict();

const waitingVersion = portSchema<WaitingVersion>(
  s
    .object({
      fingerprint: s.string().regex(listedToolFingerprintPattern),
      firstSeenAt: text,
    })
    .strict(),
);

/**
 * The names one source's latest listing holds, so the host forgets the
 * waiting versions of every other tool of it. A listing the engine reads
 * holds at most 128 listed tools, fewer than the store keeps waiting.
 */
export const forgetWaitingBody = s
  .object({ location: text, source: text, listedNames: s.array(text).max(maxWaitingTools) })
  .strict();

/** A version of a listed tool that waits for a person's approval. */
export const noteWaitingBody = s
  .object({ location: text, source: text, name: text, version: waitingVersion })
  .strict();
