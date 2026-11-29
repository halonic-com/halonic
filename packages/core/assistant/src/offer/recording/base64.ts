/*
 * Ported from halonic-com/integrations at d04a951713eedbccef3b6ce1a3a0fa7b4722eebe,
 * `tooling/record/src/scrub/base64.ts`. One change: the core has no `atob`,
 * `btoa`, `TextEncoder` or `TextDecoder`, so the bytes go through the
 * base64url and UTF-8 helpers of `@halonicjs/std` instead. They decode the
 * same values as `atob` and a fatal `TextDecoder`, except that whitespace
 * inside a value is refused rather than skipped. The recorder uses this to
 * look inside base64, the offer scan before a recording leaves this
 * computer: change both.
 */
import { decodeBase64url, decodeUtf8, encodeBase64url, encodeUtf8 } from "@halonicjs/std";

export interface Base64Style {
  /** `-` and `_` instead of `+` and `/` (RFC 4648 section 5). */
  readonly urlSafe: boolean;
  readonly padded: boolean;
}

/** Decoded text shorter than this isn't worth looking inside. */
const MIN_DECODED_LENGTH = 8;

/** How many control characters decoded text may have before we call it binary. */
const MAX_CONTROL_SHARE = 0.05;

/**
 * Decodes `value` if it is base64 (either alphabet) of readable UTF-8 text.
 * Returns `undefined` for anything else, including binary data.
 */
export function decodeBase64Text(value: string): { text: string; style: Base64Style } | undefined {
  const style = styleOf(value);
  if (style === undefined) {
    return undefined;
  }
  const bytes = decodeBytes(value);
  if (bytes === undefined || bytes.length < MIN_DECODED_LENGTH) {
    return undefined;
  }
  const text = decodeStrictUtf8(bytes);
  if (text === undefined || !isReadable(text)) {
    return undefined;
  }
  return { text, style };
}

/** Encodes `text` as UTF-8, then base64 in the given style. */
export function encodeBase64(text: string, style: Base64Style): string {
  let encoded = encodeBase64url(encodeUtf8(text));
  if (!style.urlSafe) {
    encoded = encoded.replaceAll("-", "+").replaceAll("_", "/");
  }
  return style.padded ? encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "=") : encoded;
}

function styleOf(value: string): Base64Style | undefined {
  const usesUrlAlphabet = /[-_]/.test(value);
  const usesStandardAlphabet = /[+/]/.test(value);
  if (usesUrlAlphabet && usesStandardAlphabet) {
    return undefined;
  }
  return { urlSafe: usesUrlAlphabet, padded: value.endsWith("=") };
}

const URL_SAFE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function decodeBytes(value: string): Uint8Array | undefined {
  const unpadded = value.replace(/=+$/, "");
  if (unpadded.length % 4 === 1) {
    return undefined;
  }
  const urlSafe = unpadded.replaceAll("+", "-").replaceAll("/", "_");
  return decodeBase64url(withoutStrayBits(urlSafe));
}

/**
 * Clears the bits of the last character that fall past the last byte.
 * `atob` ignores them, but `decodeBase64url` refuses a value that has any.
 */
function withoutStrayBits(value: string): string {
  const leftOver = value.length % 4;
  const last = URL_SAFE_ALPHABET.indexOf(value.charAt(value.length - 1));
  if (leftOver === 0 || last === -1) {
    return value;
  }
  // Two characters hold one byte (keep 2 bits of the last), three hold two (keep 4).
  const kept = leftOver === 2 ? 0b110000 : 0b111100;
  return value.slice(0, -1) + URL_SAFE_ALPHABET.charAt(last & kept);
}

/**
 * The text, or `undefined` when the bytes aren't valid UTF-8, as a fatal
 * `TextDecoder` does it. `decodeUtf8` writes U+FFFD for what is invalid, so
 * the text is valid only when it encodes back to the same bytes.
 */
function decodeStrictUtf8(bytes: Uint8Array): string | undefined {
  const text = decodeUtf8(bytes);
  const again = encodeUtf8(text);
  // `decodeUtf8` drops a byte order mark at the start, as `TextDecoder` does.
  const hasByteOrderMark = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  const body = hasByteOrderMark ? bytes.subarray(3) : bytes;
  const same = body.length === again.length && body.every((byte, index) => byte === again[index]);
  return same ? text : undefined;
}

function isReadable(text: string): boolean {
  let unreadable = 0;
  for (const char of text) {
    if (isUnreadable(char.codePointAt(0) ?? 0)) {
      unreadable += 1;
    }
  }
  return unreadable / text.length <= MAX_CONTROL_SHARE;
}

/** Control characters (except tab, line feed and carriage return) and the replacement character. */
function isUnreadable(code: number): boolean {
  const isControl = code < 0x20 || code === 0x7f;
  const isWhitespace = code === 0x09 || code === 0x0a || code === 0x0d;
  return (isControl && !isWhitespace) || code === 0xfffd;
}
