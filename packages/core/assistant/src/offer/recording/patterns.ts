/*
 * Ported from halonic-com/integrations at d04a951713eedbccef3b6ce1a3a0fa7b4722eebe,
 * `tooling/record/src/scrub/patterns.ts`: only the parts the secret-field
 * check and the text scan (`find-leaks.ts`) use. `looksRandom` stays
 * behind: only the scrubber uses it. One change: the auth-scheme shape in
 * `TOKEN_SHAPES` starts with a lookahead, so it runs in linear time on long
 * whitespace; it matches the same values (HAL-21779). The recorder and the offer scan
 * must agree on what a stand-in, a token and a phone number look like:
 * change both.
 */

/**
 * What keys, tokens and phone numbers look like. Shared by the scrubber and
 * the safety net, so both judge text the same way. E-mail addresses are found
 * in `emails.ts`.
 *
 * Every pattern but `AUTH_SCHEME` is global; use it with `matchAll` or
 * `replace`, which work on a copy and never share `lastIndex` between calls.
 */

/** Well-known key and token formats, by provider. */
export const TOKEN_SHAPES: readonly RegExp[] = [
  // JSON Web Tokens: header and payload are base64url JSON, so both start with "eyJ".
  /eyJ[\w-]{5,}\.eyJ[\w-]{5,}\.[\w-]*/g,
  // The value after an auth scheme, wherever it appears in text, in any case.
  // The lookahead comes first, so the lookbehind only reads back across
  // whitespace where a value starts, not from inside a long whitespace run:
  // that took quadratic time.
  /(?=[\w.~+/=-])(?<=\b(?:Bearer|Basic|Token)\s+)[\w.~+/=-]{8,}/gi,
  // OpenAI, Anthropic and others: sk-..., sk-ant-...
  /\bsk-[\w-]{16,}/g,
  // GitHub
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bgithub_pat_\w{20,}/g,
  // Slack
  /\bxox[abprs]-[\w-]{10,}/g,
  // Google API keys, OAuth client secrets, access tokens and refresh tokens
  /\bAIza[\w-]{35,}/g,
  /\bGOCSPX-[\w-]{8,}/g,
  /\bya29\.[\w-]{20,}/g,
  /(?<![\w/])1\/\/[\w-]{20,}/g,
  // AWS access key IDs
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  // Stripe-style keys
  /\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{16,}/g,
  // GitLab
  /\bglpat-[\w-]{20,}/g,
  // Our own fake keys in tests always start with this, so they're caught anywhere.
  /halonic-fake-[\w-]*/gi,
];

/** The auth scheme at the start of a header value, in any case: `Bearer `, `bearer `, `Basic `. */
export const AUTH_SCHEME = /^(?:Bearer|Basic|Digest|Token)\s+/i;

/**
 * A run of characters that could be base64, hex or a random token. Each run
 * is then checked: is it encoded text, or does it look random?
 */
export const CANDIDATE_RUN = /(?<![\w+/-])[\w+/-]{16,}={0,2}(?![\w+/=-])/g;

/**
 * Phone numbers written the way people write them: with a country code
 * (+44 7700 900123), with an area code in brackets ((555) 010-0123) or
 * split 3-3-4 (555-010-0123). A plain run of digits is not matched: IDs and
 * timestamps look the same.
 */
export const PHONE =
  /(?<![\w+])(?:\+\d{1,3}[\s.-]?(?:\(\d{1,4}\)[\s.-]?)?\d{1,4}(?:[\s.-]?\d{2,4}){1,4}|\(\d{3}\)\s?\d{3}[\s.-]\d{4}|\d{3}[.-]\d{3}[.-]\d{4})(?!\w)/g;

/** A phone match needs this many digits to count; fewer is a version, a price or a time. */
export function hasPhoneLength(match: string): boolean {
  const digits = match.replace(/\D/g, "").length;
  return digits >= 10 && digits <= 15;
}

/** The stand-ins the scrubber writes; never treated as something to remove. */
export const PLACEHOLDER = /^(?:scrubbed(?:-secret-\d+)?|<scrubbed:(?:secret|content)>)$/;
