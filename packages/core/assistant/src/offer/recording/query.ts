/**
 * Reads the query of a URL as `new URL(url).searchParams` does. The core has
 * no `URL` class (see `url-host.ts` in `@halonicjs/format`), so the ported
 * secret-field check reads queries with this instead.
 *
 * It must decode exactly as `URL` does, bad bytes included: a name that
 * decoded differently could hide a secret name, such as `token` followed by
 * a stray `%FF`, and its value would go unchecked.
 */

/** The `name=value` pairs of the query, in order, decoded. Empty when there is no query. */
export function queryParameters(url: string): [string, string][] {
  const withoutFragment = cleanedAsUrlDoes(url).split("#", 1)[0] ?? "";
  const start = withoutFragment.indexOf("?");
  if (start === -1) {
    return [];
  }
  const pairs: [string, string][] = [];
  for (const part of withoutFragment.slice(start + 1).split("&")) {
    if (part === "") {
      continue;
    }
    const equals = part.indexOf("=");
    const name = equals === -1 ? part : part.slice(0, equals);
    const value = equals === -1 ? "" : part.slice(equals + 1);
    pairs.push([decodeQueryText(name), decodeQueryText(value)]);
  }
  return pairs;
}

/** The highest code unit `URL` trims from both ends: the C0 controls and the space. */
const LAST_TRIMMED = 0x20;

/**
 * The two steps `URL` runs on its input before it parses it: trim C0
 * controls and spaces from both ends, then remove every tab, LF and CR.
 * Without them, a tab inside an escape such as `%7\t4oken` would hide the
 * name `token`.
 */
function cleanedAsUrlDoes(url: string): string {
  let start = 0;
  let end = url.length;
  while (start < end && url.charCodeAt(start) <= LAST_TRIMMED) {
    start += 1;
  }
  while (end > start && url.charCodeAt(end - 1) <= LAST_TRIMMED) {
    end -= 1;
  }
  return url.slice(start, end).replace(/[\t\n\r]/g, "");
}

/**
 * A run of `%XX` escapes. A run is decoded as one string of bytes, so a
 * character of several UTF-8 bytes stays whole. Text between runs can't
 * continue a character, so decoding run by run gives what `URL` gives.
 */
const ESCAPE_RUN = /(?:%[0-9A-Fa-f]{2})+/g;

/** `+` is a space in a query; escapes are UTF-8 bytes. A `%` without two hex digits stays. */
function decodeQueryText(text: string): string {
  return text.replaceAll("+", " ").replace(ESCAPE_RUN, (run) => {
    const bytes: number[] = [];
    for (let index = 0; index < run.length; index += 3) {
      bytes.push(Number.parseInt(run.slice(index + 1, index + 3), 16));
    }
    return decodeUtf8(bytes);
  });
}

/** Stands in for bytes that aren't UTF-8, as `URL` writes them. */
const REPLACEMENT = "�";

/**
 * UTF-8 as the WHATWG Encoding standard decodes it, which is what `URL`
 * uses: each broken sequence becomes one U+FFFD, and the byte that broke
 * it is read again as the start of the next character.
 */
function decodeUtf8(bytes: readonly number[]): string {
  let text = "";
  let index = 0;
  while (index < bytes.length) {
    const character = readCharacter(bytes, index);
    text += character.text;
    index += character.length;
  }
  return text;
}

/** What a lead byte starts: how many bytes follow, its bits, and the range of the next byte. */
interface Sequence {
  readonly following: number;
  readonly bits: number;
  readonly lower: number;
  readonly upper: number;
}

/** The sequence a byte starts; undefined for a byte that can't start a character of several bytes. */
function sequenceOf(byte: number): Sequence | undefined {
  if (byte >= 0xc2 && byte <= 0xdf) {
    return { following: 1, bits: byte & 0x1f, lower: 0x80, upper: 0xbf };
  }
  if (byte >= 0xe0 && byte <= 0xef) {
    const lower = byte === 0xe0 ? 0xa0 : 0x80;
    return { following: 2, bits: byte & 0x0f, lower, upper: byte === 0xed ? 0x9f : 0xbf };
  }
  if (byte >= 0xf0 && byte <= 0xf4) {
    const lower = byte === 0xf0 ? 0x90 : 0x80;
    return { following: 3, bits: byte & 0x07, lower, upper: byte === 0xf4 ? 0x8f : 0xbf };
  }
  return undefined;
}

/** One character from `start`: its text and how many bytes it used. */
function readCharacter(bytes: readonly number[], start: number): { text: string; length: number } {
  const lead = bytes[start] ?? 0;
  if (lead <= 0x7f) {
    return { text: String.fromCharCode(lead), length: 1 };
  }
  const sequence = sequenceOf(lead);
  if (sequence === undefined) {
    return { text: REPLACEMENT, length: 1 };
  }
  let codePoint = sequence.bits;
  for (let offset = 1; offset <= sequence.following; offset += 1) {
    const byte = bytes[start + offset];
    const lower = offset === 1 ? sequence.lower : 0x80;
    const upper = offset === 1 ? sequence.upper : 0xbf;
    if (byte === undefined || byte < lower || byte > upper) {
      // The bytes so far are one U+FFFD; the one that broke them starts the next character.
      return { text: REPLACEMENT, length: offset };
    }
    codePoint = (codePoint << 6) | (byte & 0x3f);
  }
  return { text: String.fromCodePoint(codePoint), length: sequence.following + 1 };
}
