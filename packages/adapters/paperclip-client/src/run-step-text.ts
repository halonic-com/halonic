import type { TeamRunCommandPart } from "@halonicjs/ports";
import { findSecretShape, isSecretVariableName } from "@halonicjs/std";
import { findRuleMatches, secretRules } from "@halonicjs/std/secret-rules";

/** How many characters of a command or reason are shown before an ellipsis (Julian's rule 2). */
export const shownTextCap = 500;

/** How many characters of one turn's thinking are shown before an ellipsis. */
export const shownThinkingCap = 2_000;

/**
 * The longest text the pass reads at all. A longer one is shown as the fixed
 * label: some patterns look back along the line, which costs more on a long one.
 */
const readTextCap = 20_000;

/** The marker Paperclip writes where it hid a value before it stored the log. */
const paperclipMarker = "***REDACTED***";

/** A stretch of the text to hide, from `start` up to `end`. */
interface Span {
  start: number;
  end: number;
}

/**
 * Flags whose next value is hidden whatever its shape: any long flag whose
 * name holds a secret word (`--token`, `--api-key`, `--password=…`), `-p`,
 * and curl's header and user flags, whose values carry credentials. After a
 * space, a word starting with `-` is the next flag, never a value, so a bare
 * flag such as curl's `-s` can't swallow the `-H` after it.
 */
const valueFlag = /(?<=^|\s)(--?[A-Za-z][\w-]*)(?:=|\s+(?!-))("[^"]*"|'[^']*'|[^\s"']+)/g;

/** curl's flags that take a header or a `user:password` pair. */
const credentialFlags = new Set(["-H", "--header", "-u", "--user", "--oauth2-bearer"]);

/**
 * Short flags whose value is a password, as in `docker login -p` and
 * `sshpass -p`. `mkdir -p •••` is the accepted cost of hiding them everywhere.
 */
const passwordFlags = new Set(["-p"]);

/**
 * A name that holds a secret word anywhere, such as `PGPASSWORD` or
 * `NPMTOKEN`. For hiding, matching too much is the safe side (Julian's rule 2).
 */
const secretWord = /TOKEN|SECRET|KEY|PASS|AUTH/i;

/**
 * `NAME=value` assignments, as a command's environment or a shell variable,
 * also inside quotes (`-e "DB_PASSWORD=…"`) or after a flag's `=` (`--env=API_KEY=…`).
 */
const assignment = /(?<=^|[\s;&|("'=])([A-Za-z_][A-Za-z0-9_]*)=("[^"]*"|'[^']*'|[^\s"';&|)]+)/g;

/** A bearer or basic credential after its scheme, in a header written anywhere. */
const schemeCredential = /\b(?:Bearer|Basic|Token)\s+([^\s"']+)/gi;

/** The password in a URL's user part: what comes after `user:` and before `@host`. */
const urlPassword = /(?<=[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:)[^\s/@]+(?=@)/gi;

/** mysql's attached password, `-pSECRET`, which has no space before the value. */
const mysqlPassword = /(?<=\bmysql\w*\b.*\s-p)[^\s]+/g;

/**
 * Absolute paths: a home folder becomes `~`, any other path keeps only its
 * last two parts, so no user, workspace or temporary folder is shown.
 */
const homePath = /(?:\/home|\/Users)\/[^/\s"']+/g;
const absolutePath = /(?<![\w.~])\/(?:[^\s/"'`;|&()]+\/){2,}[^\s/"'`;|&()]*/g;

/**
 * The command or text in parts, with every value our pass hides as a
 * hidden part, absolute paths shortened and the whole capped at `cap`
 * characters. `undefined` when the pass isn't sure: a value it would hide
 * is still there after hiding, or anything throws. The caller shows a fixed
 * label then, never the text (Julian's rule 3: fail closed).
 */
export function shownParts(
  raw: string,
  cap: number = shownTextCap,
): readonly TeamRunCommandPart[] | undefined {
  if (raw.length > readTextCap) return undefined;
  try {
    const parts = capParts(splitParts(raw, hiddenSpans(raw)), cap);
    return isClean(parts) ? parts : undefined;
  } catch {
    return undefined;
  }
}

/** Every stretch of `raw` our pass hides, sorted and merged. */
function hiddenSpans(raw: string): Span[] {
  return merged([...knownFormatSpans(raw), ...shellValueSpans(raw)]);
}

/** Every copy of Paperclip's marker and of each value a shared secret rule finds. */
function knownFormatSpans(raw: string): Span[] {
  const spans: Span[] = [];
  const hideText = (value: string): void => {
    for (let at = raw.indexOf(value); at !== -1; at = raw.indexOf(value, at + 1)) {
      spans.push({ start: at, end: at + value.length });
    }
  };
  hideText(paperclipMarker);
  for (const rule of secretRules) {
    for (const line of raw.split("\n")) {
      for (const value of findRuleMatches(rule, line)) hideText(value);
    }
  }
  return spans;
}

/** Values the shell's own shapes mark as secret, whatever they look like. */
function shellValueSpans(raw: string): Span[] {
  const spans: Span[] = [];
  for (const match of raw.matchAll(valueFlag)) {
    const [, flag = "", value = ""] = match;
    const name = flag.replace(/^-+/, "");
    if (credentialFlags.has(flag)) hideHeaderValue(spans, match, value);
    else if (passwordFlags.has(flag)) pushGroup(spans, match, value);
    else if (flag.startsWith("--") && holdsSecretWord(name)) pushGroup(spans, match, value);
  }
  for (const match of raw.matchAll(assignment)) {
    const [, name = "", value = ""] = match;
    if (holdsSecretWord(name)) pushGroup(spans, match, value);
  }
  for (const match of raw.matchAll(schemeCredential)) pushGroup(spans, match, match[1] ?? "");
  for (const match of raw.matchAll(urlPassword)) pushAt(spans, match.index, match[0]);
  for (const match of raw.matchAll(mysqlPassword)) pushAt(spans, match.index, match[0]);
  return spans;
}

function holdsSecretWord(name: string): boolean {
  return secretWord.test(name) || isSecretVariableName(name);
}

/**
 * A header or `user:password` value: the part after its first colon, or
 * the whole value when it has none, without the quotes around it.
 */
function hideHeaderValue(spans: Span[], match: RegExpMatchArray, value: string): void {
  const unquoted = /^["']/.test(value) ? value.slice(1, -1) : value;
  const valueAt =
    (match.index ?? 0) + match[0].length - value.length + (unquoted === value ? 0 : 1);
  const colon = unquoted.indexOf(":");
  const hiddenFrom = colon === -1 ? 0 : colon + 1;
  const hidden = unquoted.slice(hiddenFrom).trimStart();
  if (hidden === "") return;
  pushAt(spans, valueAt + unquoted.length - hidden.length, hidden);
}

/** The value at the end of `match`, without the quotes around it. */
function pushGroup(spans: Span[], match: RegExpMatchArray, value: string): void {
  const unquoted = /^["']/.test(value) ? value.slice(1, -1) : value;
  if (unquoted === "") return;
  const valueAt =
    (match.index ?? 0) + match[0].length - value.length + (unquoted === value ? 0 : 1);
  pushAt(spans, valueAt, unquoted);
}

function pushAt(spans: Span[], start: number | undefined, value: string): void {
  if (start === undefined || value === "") return;
  spans.push({ start, end: start + value.length });
}

/** The spans sorted by start, with touching or overlapping ones joined. */
function merged(spans: Span[]): Span[] {
  const sorted = [...spans].sort((left, right) => left.start - right.start);
  const joined: Span[] = [];
  for (const span of sorted) {
    const last = joined.at(-1);
    if (last !== undefined && span.start <= last.end) last.end = Math.max(last.end, span.end);
    else joined.push({ ...span });
  }
  return joined;
}

/** The text cut at the spans: visible stretches with paths shortened, and hidden parts. */
function splitParts(raw: string, spans: readonly Span[]): TeamRunCommandPart[] {
  const parts: TeamRunCommandPart[] = [];
  let at = 0;
  for (const span of spans) {
    if (span.start > at) parts.push({ text: shortenPaths(raw.slice(at, span.start)) });
    parts.push({ hidden: true });
    at = span.end;
  }
  if (at < raw.length) parts.push({ text: shortenPaths(raw.slice(at)) });
  return parts;
}

/** `text` with a home folder as `~` and any other absolute path as `…/` and its last two parts. */
export function shortenPaths(text: string): string {
  return text.replace(homePath, "~").replace(absolutePath, (path) => {
    const names = path.split("/").filter((name) => name !== "");
    return names.length <= 2 ? path : `…/${names.slice(-2).join("/")}`;
  });
}

/** The parts cut after `cap` visible characters, with an ellipsis when anything was cut. */
function capParts(parts: readonly TeamRunCommandPart[], cap: number): TeamRunCommandPart[] {
  const capped: TeamRunCommandPart[] = [];
  let left = cap;
  for (const part of parts) {
    if (part.text === undefined) {
      capped.push(part);
      continue;
    }
    if (part.text.length >= left) {
      capped.push({ text: `${part.text.slice(0, left).trimEnd()}…` });
      return capped;
    }
    capped.push(part);
    left -= part.text.length;
  }
  return capped;
}

/**
 * Whether the visible text is clear of every format our pass knows: the
 * shared secret rules, the shared secret shapes, and Paperclip's marker.
 * Each visible part is checked on its own and joined, so a secret can't be
 * pieced together across a hidden part either.
 */
function isClean(parts: readonly TeamRunCommandPart[]): boolean {
  const visible = parts.map((part) => part.text ?? "\n").join("");
  if (visible.includes(paperclipMarker) || findSecretShape(visible) !== undefined) return false;
  return secretRules.every((rule) =>
    visible.split("\n").every((line) => findRuleMatches(rule, line).length === 0),
  );
}
