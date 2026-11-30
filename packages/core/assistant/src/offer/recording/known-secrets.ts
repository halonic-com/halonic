/*
 * Ported from halonic-com/integrations at d04a951713eedbccef3b6ce1a3a0fa7b4722eebe,
 * `tooling/record/src/scrub/known-secrets.ts`. Three changes: the imports,
 * the form encoding is written out in `encodeFormComponent`, because the
 * core has no `URLSearchParams`, and the constructor takes `wholeOnly`
 * values, for the offer scan's profile values. The recorder finds the kit's key values
 * with it, the offer scan before a recording leaves this computer: change
 * both.
 */
import { encodeBase64 } from "./base64.ts";
import { mergeRanges, type TextRange } from "./text-ranges.ts";

/** Secrets shorter than this are only found whole; pieces of them would match too often. */
const MIN_LENGTH_FOR_PIECES = 20;

/** The shortest piece of a secret that still counts as a leak. */
const PIECE_LENGTH = 10;

/**
 * Finds the exact key values the kit added during a recording (in tests,
 * the fake keys). This is the strongest rule: it doesn't depend on what a
 * key looks like. It also finds:
 * - the key URL-encoded (as `encodeURIComponent` and as form data do it)
 *   or base64-encoded
 * - long pieces of the key, so a key split across the URL and the body
 *   is still found in both places
 *
 * The values only live in memory for the length of the recording.
 */
export class KnownSecrets {
  private readonly wholeValues: readonly string[];
  private readonly pieceSources: readonly string[];

  /**
   * @param wholeOnly values found whole and encoded, never in pieces, such
   * as the user's e-mail: a piece of it, like their company's domain, is
   * ordinary text in a URL
   */
  constructor(secrets: readonly string[], wholeOnly: readonly string[] = []) {
    const nonEmpty = secrets.filter((secret) => secret.length > 0);
    const wholeOnlyNonEmpty = wholeOnly.filter((value) => value.length > 0);
    this.wholeValues = unique([...nonEmpty, ...wholeOnlyNonEmpty].flatMap(encodingsOf)).sort(
      (a, b) => b.length - a.length,
    );
    this.pieceSources = nonEmpty.filter((secret) => secret.length >= MIN_LENGTH_FOR_PIECES);
  }

  /** Every place in `text` that holds a known secret, an encoding of one, or a long piece of one. */
  find(text: string): TextRange[] {
    return mergeRanges([...this.findWhole(text), ...this.findPieces(text)]);
  }

  /** True when all of `value` is a known secret (or an encoding of one). */
  isWhole(value: string): boolean {
    return this.wholeValues.includes(value);
  }

  private findWhole(text: string): TextRange[] {
    const found: TextRange[] = [];
    for (const value of this.wholeValues) {
      let start = text.indexOf(value);
      while (start !== -1) {
        found.push({ start, end: start + value.length });
        start = text.indexOf(value, start + value.length);
      }
    }
    return found;
  }

  private findPieces(text: string): TextRange[] {
    const found: TextRange[] = [];
    for (const secret of this.pieceSources) {
      let start = 0;
      while (start + PIECE_LENGTH <= text.length) {
        const piece = text.slice(start, start + PIECE_LENGTH);
        if (!secret.includes(piece)) {
          start += 1;
          continue;
        }
        // Grow the piece for as long as it is still part of the secret.
        let end = start + PIECE_LENGTH;
        while (end < text.length && secret.includes(text.slice(start, end + 1))) {
          end += 1;
        }
        found.push({ start, end });
        start = end;
      }
    }
    return found;
  }
}

function encodingsOf(secret: string): string[] {
  const base64 = encodeBase64(secret, { urlSafe: false, padded: true });
  const base64Url = encodeBase64(secret, { urlSafe: true, padded: false });
  // As it appears inside a JSON string, for when a saved file is scanned.
  const jsonEscaped = JSON.stringify(secret).slice(1, -1);
  // Form data and `URLSearchParams` encode `~!'()*` and spaces differently
  // from `encodeURIComponent`, so both forms are looked for.
  return [
    secret,
    jsonEscaped,
    encodeURIComponent(secret),
    encodeFormComponent(secret),
    base64,
    base64.replace(/=+$/, ""),
    base64Url,
  ];
}

/** Letters, digits and `*-._`: what `application/x-www-form-urlencoded` leaves as it is. */
const FORM_PLAIN_CHARACTER = /[A-Za-z0-9*\-._]/;

/**
 * The text as one form value, as `URLSearchParams` writes it: a space as
 * `+`, letters, digits and `*-._` as they are, and everything else as
 * percent-encoded UTF-8.
 */
function encodeFormComponent(text: string): string {
  return Array.from(text, (character) => {
    if (character === " ") {
      return "+";
    }
    if (FORM_PLAIN_CHARACTER.test(character)) {
      return character;
    }
    return encodeURIComponent(character).replace(
      /[!'()~]/g,
      (unreserved) => `%${unreserved.charCodeAt(0).toString(16).toUpperCase()}`,
    );
  }).join("");
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}
