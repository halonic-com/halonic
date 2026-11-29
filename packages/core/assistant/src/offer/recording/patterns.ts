/*
 * Ported from halonic-com/integrations at d04a951713eedbccef3b6ce1a3a0fa7b4722eebe,
 * `tooling/record/src/scrub/patterns.ts`: only the parts the secret-field
 * check uses, unchanged. The recorder and the offer scan must agree on what
 * a stand-in is: change both.
 */

/** The auth scheme at the start of a header value, in any case: `Bearer `, `bearer `, `Basic `. */
export const AUTH_SCHEME = /^(?:Bearer|Basic|Digest|Token)\s+/i;

/** The stand-ins the scrubber writes; never treated as something to remove. */
export const PLACEHOLDER = /^(?:scrubbed(?:-secret-\d+)?|<scrubbed:(?:secret|content)>)$/;
