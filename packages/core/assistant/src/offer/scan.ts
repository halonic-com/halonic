import { findRuleMatches, isPlaceholder, secretRules } from "@halonicjs/std/secret-rules";
import { findRealEmails } from "./emails.ts";
import { findTextLeaks, type TextLeakKind } from "./recording/find-leaks.ts";
import { PLACEHOLDER as RECORDER_STAND_IN } from "./recording/patterns.ts";
import { findSecretFields } from "./recording/secret-fields.ts";

/**
 * The pre-send scans for "Offer to Halonic": the last check, in Studio, on
 * exactly the text that would leave this computer. Any finding blocks
 * sending. A finding names the file, the line and the kind, never the
 * value, so the screen can show it without repeating what it found.
 *
 * Four scans run here: the repo's secret rules, the recorder's check of
 * secret fields in a recording, the recorder's text scan, and the user's own values
 * (the integration's setting values, the profile name and e-mail, and any
 * e-mail address outside the example domains). A user value is also found
 * as it is written in a JSON or JS string and in a URL or form body; any
 * other address as written or with its `@` URL-encoded (`%40`). Stored key
 * values are not checked here: row 4 of the I6 plan (HAL-18392) adds a shell
 * command for them, so they never reach the page.
 */

/** One file of the offer, with the exact text that would be sent. */
export interface OfferFile {
  /** The path in the pull request, such as `integrations/offered/shop/OFFER.md`. */
  readonly path: string;
  readonly text: string;
}

/** One setting of the integration, as the user filled it in. */
export interface SettingValue {
  readonly name: string;
  readonly value: string;
}

/** The user's own values, which must not leave with the offer. */
export interface UserValues {
  readonly settings: readonly SettingValue[];
  readonly profileName: string | undefined;
  readonly profileEmail: string | undefined;
}

/** One of the user's own values, named but never shown. */
export type UserValueKind =
  | { readonly kind: "setting"; readonly setting: string }
  | { readonly kind: "profile-name" }
  | { readonly kind: "profile-email" };

/** What a finding is. None of the kinds carries the value. */
export type OfferFindingKind =
  | { readonly kind: "secret"; readonly rule: string }
  | { readonly kind: "email" }
  /**
   * A value under a secret name in a recording that isn't a stand-in, such
   * as a short password in `X-Access-Token`. `field` is where it sits, such
   * as `exchanges[0].request.headers.x-access-token`: names only.
   */
  | { readonly kind: "secret-field"; readonly field: string }
  /**
   * What the recorder's text scan finds in any file: a setting value (also
   * encoded, or a long piece of it), the fake-key marker, a token shape, an
   * e-mail address or a phone number, also inside base64 or URL-encoded text.
   */
  | { readonly kind: "leak"; readonly leak: TextLeakKind }
  | UserValueKind;

/**
 * A finding, safe to show on this computer: the file, the line and the kind.
 * A recording's field path is made of names from the file, so findings are
 * shown to the user only, never logged or sent.
 */
export type OfferFinding = OfferFindingKind & {
  readonly file: string;
  /** The 1-based line; undefined when the file's path or a recording's field is what matches. */
  readonly line: number | undefined;
};

export interface OfferScan {
  readonly findings: readonly OfferFinding[];
  /** User values too short to look for without matching ordinary words. */
  readonly notChecked: readonly UserValueKind[];
}

/** A shorter value, such as `eu` or `10`, would match all over ordinary code. */
export const shortestCheckedValue = 4;

/**
 * A user value and how to find it: any of its written forms, whole, in any
 * case, not inside a longer word.
 */
interface UserValuePattern {
  readonly kind: UserValueKind;
  readonly pattern: RegExp;
}

function escapeForPattern(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

/**
 * How a value can appear in the files: as typed, escaped inside a JSON or
 * JS string (`"` and `\`), and encoded in a URL (`@` as `%40`) or a form
 * body (a space as `+`).
 */
function writtenForms(value: string): string[] {
  // A lone surrogate would make encodeURIComponent throw; the typed form still matches.
  const inUrl = encodeURIComponent(value.toWellFormed());
  const forms = [value, JSON.stringify(value).slice(1, -1), inUrl, inUrl.replaceAll("%20", "+")];
  return [...new Set(forms)];
}

function userValuePatterns(user: UserValues): {
  patterns: UserValuePattern[];
  notChecked: UserValueKind[];
} {
  const values: [UserValueKind, string | undefined][] = [
    ...user.settings.map(({ name, value }): [UserValueKind, string] => [
      { kind: "setting", setting: name },
      value,
    ]),
    [{ kind: "profile-name" }, user.profileName],
    [{ kind: "profile-email" }, user.profileEmail],
  ];
  const patterns: UserValuePattern[] = [];
  const notChecked: UserValueKind[] = [];
  for (const [kind, raw] of values) {
    const value = raw?.trim() ?? "";
    if (value === "") {
      continue;
    }
    if (value.length < shortestCheckedValue) {
      notChecked.push(kind);
      continue;
    }
    const anyForm = writtenForms(value).map(escapeForPattern).join("|");
    patterns.push({
      kind,
      pattern: new RegExp(`(?<![\\p{L}\\p{N}])(?:${anyForm})(?![\\p{L}\\p{N}])`, "iu"),
    });
  }
  return { patterns, notChecked };
}

/**
 * The repo's secret rules on one line. A recorder's stand-in, such as a
 * numbered `scrubbed-secret-<n>` under an OAuth token field, is no secret:
 * the rules would read it as a token, and the recorder's own check judges it.
 */
function findSecrets(line: string): OfferFindingKind[] {
  const found: OfferFindingKind[] = [];
  for (const rule of secretRules) {
    for (const value of findRuleMatches(rule, line)) {
      if (!isPlaceholder(value) && !RECORDER_STAND_IN.test(value)) {
        found.push({ kind: "secret", rule: rule.name });
      }
    }
  }
  return found;
}

/**
 * The user values on a line, then any other real e-mail address, also one
 * whose `@` is URL-encoded. The profile e-mail is reported once, as itself,
 * not again as an address.
 */
function findUserValues(
  line: string,
  patterns: readonly UserValuePattern[],
  profileEmail: string | undefined,
): OfferFindingKind[] {
  const found: OfferFindingKind[] = patterns
    .filter(({ pattern }) => pattern.test(line))
    .map(({ kind }) => kind);
  const own = profileEmail?.trim().toLowerCase();
  for (const address of findRealEmails(line.replaceAll(/%40/gi, "@"))) {
    if (address.toLowerCase() !== own) {
      found.push({ kind: "email" });
    }
  }
  return found;
}

/** Both scans over one line of a file, or over a file's path. */
function scanLine(
  line: string,
  patterns: readonly UserValuePattern[],
  profileEmail: string | undefined,
): OfferFindingKind[] {
  return [...findSecrets(line), ...findUserValues(line, patterns, profileEmail)];
}

/**
 * The recorder's own check, so a recording leaves only as the recorder
 * would have saved it. It runs on every file: a recording is known by its
 * `exchanges`, so leaving out the `halonic.recording/1` line doesn't skip
 * it. Text that isn't JSON or has no exchanges gives nothing.
 */
function findRecordingFields(file: OfferFile): OfferFinding[] {
  return findSecretFields(file.text).map((field) => ({
    kind: "secret-field",
    field,
    file: file.path,
    line: undefined,
  }));
}

/**
 * The user values the text scan looks for as known secrets, so it also
 * finds them base64-encoded or in long pieces: the setting values, the
 * profile name and the profile e-mail. Only the ones long enough to check,
 * trimmed and made well-formed, because a lone surrogate would make
 * URL-encoding them throw (the user value check still finds the typed form).
 */
function knownUserSecrets(user: UserValues): string[] {
  return [...user.settings.map(({ value }) => value), user.profileName, user.profileEmail]
    .map((value) => value?.trim() ?? "")
    .filter((value) => value.length >= shortestCheckedValue)
    .map((value) => value.toWellFormed());
}

/**
 * The finding kinds on a line that already name what a text leak found
 * there, more precisely: a user value by its kind, a key by its rule, an
 * address as the profile e-mail or as any address.
 */
const alreadyNamedBy: Record<TextLeakKind, readonly OfferFindingKind["kind"][]> = {
  "known-secret": ["setting", "profile-name", "profile-email"],
  "fake-key": ["secret"],
  "token-shape": ["secret"],
  email: ["email", "profile-email"],
  phone: [],
};

/**
 * Finds the 1-based line that holds a character offset. The line starts are
 * worked out once, so placing many leaks in a large file stays fast.
 */
class LineIndex {
  /** The offset where each line starts, in order. */
  private readonly starts: number[] = [0];

  constructor(text: string) {
    let newline = text.indexOf("\n");
    while (newline !== -1) {
      this.starts.push(newline + 1);
      newline = text.indexOf("\n", newline + 1);
    }
  }

  /** A binary search for the last line that starts at or before the offset. */
  lineAt(offset: number): number {
    let low = 0;
    let high = this.starts.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if ((this.starts[middle] ?? 0) <= offset) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }
    return low + 1;
  }
}

/**
 * The recorder's text scan over a whole file and over its path, so a
 * recording leaves only as the recorder would have saved it. A leak in the
 * text is placed on its line (inside base64 or URL-encoded text, the line
 * where the encoded run starts); a leak in the path has no line. A leak is
 * dropped when an earlier scan already named it in the same place, and a
 * kind is reported once per place.
 */
function findFileTextLeaks(
  file: OfferFile,
  knownSecrets: readonly string[],
  earlier: readonly OfferFinding[],
): OfferFinding[] {
  const named = new Set(
    earlier
      .filter((finding) => finding.file === file.path)
      .map((finding) => `${finding.line}:${finding.kind}`),
  );
  const lines = new LineIndex(file.text);
  const placed = [
    ...findTextLeaks(file.path, knownSecrets).map((leak) => ({ leak, line: undefined })),
    ...findTextLeaks(file.text, knownSecrets).map((leak) => ({
      leak,
      line: lines.lineAt(leak.offset),
    })),
  ];
  const findings: OfferFinding[] = [];
  const reported = new Set<string>();
  for (const { leak, line } of placed) {
    const key = `${line}:${leak.kind}`;
    if (
      reported.has(key) ||
      alreadyNamedBy[leak.kind].some((kind) => named.has(`${line}:${kind}`))
    ) {
      continue;
    }
    reported.add(key);
    findings.push({ kind: "leak", leak: leak.kind, file: file.path, line });
  }
  return findings;
}

/** Runs every scan over every file of the offer, its path included. */
export function scanOffer(files: readonly OfferFile[], user: UserValues): OfferScan {
  const { patterns, notChecked } = userValuePatterns(user);
  const knownSecrets = knownUserSecrets(user);
  const findings: OfferFinding[] = [];
  for (const file of files) {
    for (const kind of scanLine(file.path, patterns, user.profileEmail)) {
      findings.push({ ...kind, file: file.path, line: undefined });
    }
    file.text.split("\n").forEach((text, index) => {
      for (const kind of scanLine(text, patterns, user.profileEmail)) {
        findings.push({ ...kind, file: file.path, line: index + 1 });
      }
    });
    findings.push(...findFileTextLeaks(file, knownSecrets, findings));
    findings.push(...findRecordingFields(file));
  }
  return { findings, notChecked };
}
