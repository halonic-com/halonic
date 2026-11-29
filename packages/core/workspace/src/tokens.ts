// `tokens.yaml`: the workspace's list of access tokens, metadata only. It
// says which tokens exist, where they live and when each needs a look; it
// never holds a token's value, and refuses a file that looks like it does
// (HAL-17826, the secret-shape check of HAL-1844).

import { err, findSecretShape, ok, type Result, type SecretShape } from "@halonicjs/std";
import { readYaml } from "@halonicjs/yaml";

/** The file's name, at the workspace root. */
export const tokensFileName = "tokens.yaml";

/** Days between reviews when a token names no `next_review`. */
export const defaultReviewDays = 90;
/** Days between reviews for a token marked `broad`, one that can do much. */
export const broadReviewDays = 30;
/** Days ahead a due date gets a notice. */
export const noticeDays = 30;
/** Days ahead a due date needs a review. */
export const reviewDays = 7;

/** One token as `tokens.yaml` lists it. Dates are `YYYY-MM-DD`. */
export interface TokenEntry {
  readonly name: string;
  readonly provider: string;
  readonly purpose: string;
  readonly scopes: readonly string[];
  /** Where the value is kept, such as "OS keychain" or "GitHub Actions secret". */
  readonly storedIn: readonly string[];
  /** What uses it, such as "release workflow". */
  readonly usedIn: readonly string[];
  readonly owner: string;
  readonly created: string;
  readonly expires?: string;
  readonly nextReview?: string;
  /** Wide scopes: reviewed every {@link broadReviewDays} days instead of {@link defaultReviewDays}. */
  readonly broad: boolean;
}

/** Why `tokens.yaml` was refused. A secret's text is never in it, only its kind. */
export type TokensProblem =
  | { readonly kind: "yaml"; readonly message: string; readonly line?: number }
  | { readonly kind: "shape"; readonly path: string; readonly message: string }
  | { readonly kind: "secret"; readonly path: string; readonly shape: SecretShape };

const knownKeys = new Set<string>([
  "name",
  "provider",
  "purpose",
  "scopes",
  "stored_in",
  "used_in",
  "owner",
  "created",
  "expires",
  "next_review",
  "broad",
]);
const isoDate = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Reads `tokens.yaml`: a `tokens:` list of entries. Any text anywhere in the
 * file that looks like a token value refuses the whole file, before its
 * shape is checked, so a pasted key is reported as such.
 *
 * @example
 * readTokens("tokens:\n  - name: deploy\n    ...");
 */
export function readTokens(text: string): Result<readonly TokenEntry[], TokensProblem> {
  const read = readYaml(text);
  if (!read.ok) {
    return err({ kind: "yaml", message: read.error.message, line: read.error.line });
  }
  const secret = findSecretIn(read.value.data, "");
  if (secret !== undefined) return err(secret);
  const data = read.value.data;
  if (data === null) return ok([]);
  if (!isRecord(data) || !Array.isArray(data["tokens"])) {
    return err({ kind: "shape", path: "tokens", message: "needs a list of tokens" });
  }
  const entries: TokenEntry[] = [];
  for (const [index, item] of data["tokens"].entries()) {
    const entry = readEntry(item, `tokens[${index}]`);
    if (!entry.ok) return entry;
    entries.push(entry.value);
  }
  return ok(entries);
}

function findSecretIn(value: unknown, path: string): TokensProblem | undefined {
  if (typeof value === "string") {
    const shape = findSecretShape(value);
    return shape === undefined ? undefined : { kind: "secret", path, shape };
  }
  return childrenOf(value, path).reduce<TokensProblem | undefined>(
    (found, [childPath, child]) => found ?? findSecretIn(child, childPath),
    undefined,
  );
}

/** A list's items and a map's keys and values, each with its path, for {@link findSecretIn}. */
function childrenOf(value: unknown, path: string): (readonly [string, unknown])[] {
  if (Array.isArray(value)) {
    return value.map((item, index) => [`${path}[${index}]`, item] as const);
  }
  if (!isRecord(value)) return [];
  return Object.entries(value).flatMap(([key, item]) => {
    const childPath = path ? `${path}.${key}` : key;
    return [[childPath, key] as const, [childPath, item] as const];
  });
}

type FieldResult<T> = Result<T, string>;

function readText(value: unknown): FieldResult<string> {
  return typeof value === "string" && value.trim() !== "" ? ok(value) : err("needs a text");
}

function readList(value: unknown): FieldResult<readonly string[]> {
  const list = value ?? [];
  return Array.isArray(list) && list.every((entry) => typeof entry === "string")
    ? ok(list)
    : err("needs a list of texts");
}

function readDate(value: unknown): FieldResult<string> {
  return typeof value === "string" && isValidDate(value)
    ? ok(value)
    : err("needs a date as YYYY-MM-DD");
}

function readOptionalDate(value: unknown): FieldResult<string | undefined> {
  return value === undefined ? ok(undefined) : readDate(value);
}

function readBroad(value: unknown): FieldResult<boolean> {
  const broad = value ?? false;
  return typeof broad === "boolean" ? ok(broad) : err("needs true or false");
}

/** Reads one entry's fields, in the file's order, stopping at the first that's wrong. */
class EntryReader {
  problem: TokensProblem | undefined;

  private readonly item: Record<string, unknown>;
  private readonly path: string;

  constructor(item: Record<string, unknown>, path: string) {
    this.item = item;
    this.path = path;
  }

  field<T>(key: string, read: (value: unknown) => FieldResult<T>): T {
    const result = read(this.item[key]);
    if (result.ok) return result.value;
    this.problem ??= { kind: "shape", path: `${this.path}.${key}`, message: result.error };
    return undefined as T;
  }
}

function readEntry(item: unknown, path: string): Result<TokenEntry, TokensProblem> {
  if (!isRecord(item)) return err({ kind: "shape", path, message: "needs to be a map" });
  const unknownKey = Object.keys(item).find((key) => !knownKeys.has(key));
  if (unknownKey !== undefined) {
    return err({
      kind: "shape",
      path: `${path}.${unknownKey}`,
      message: "isn't a field tokens.yaml has",
    });
  }
  const reader = new EntryReader(item, path);
  const entry: TokenEntry = {
    name: reader.field("name", readText),
    provider: reader.field("provider", readText),
    purpose: reader.field("purpose", readText),
    scopes: reader.field("scopes", readList),
    storedIn: reader.field("stored_in", readList),
    usedIn: reader.field("used_in", readList),
    owner: reader.field("owner", readText),
    created: reader.field("created", readDate),
    broad: reader.field("broad", readBroad),
  };
  const expires = reader.field("expires", readOptionalDate);
  const nextReview = reader.field("next_review", readOptionalDate);
  if (reader.problem !== undefined) return err(reader.problem);
  return ok({
    ...entry,
    ...(expires === undefined ? {} : { expires }),
    ...(nextReview === undefined ? {} : { nextReview }),
  });
}

/** How soon a token needs attention. */
export type TokenDueLevel = "ok" | "notice" | "review";

/** A token's next due date, what it is for, and how near it is. */
export interface TokenDue {
  readonly token: TokenEntry;
  /** The earlier of the expiry and the review date. */
  readonly dueOn: string;
  readonly reason: "expires" | "review";
  /** Days from today; negative when it has passed. */
  readonly daysLeft: number;
  readonly level: TokenDueLevel;
}

/**
 * When `token` is next due, counted from `today` (`YYYY-MM-DD`). Without a
 * `next_review` the review falls {@link defaultReviewDays} days after
 * `created`, or {@link broadReviewDays} for a broad token. Within
 * {@link reviewDays} days, or past, it needs a review; within
 * {@link noticeDays} days it gets a notice.
 */
export function tokenDue(token: TokenEntry, today: string): TokenDue {
  const review =
    token.nextReview ?? addDays(token.created, token.broad ? broadReviewDays : defaultReviewDays);
  const expiresFirst = token.expires !== undefined && token.expires <= review;
  const dueOn = expiresFirst ? (token.expires as string) : review;
  const daysLeft = daysBetween(today, dueOn);
  return {
    token,
    dueOn,
    reason: expiresFirst ? "expires" : "review",
    daysLeft,
    level: dueLevel(daysLeft),
  };
}

function dueLevel(daysLeft: number): TokenDueLevel {
  if (daysLeft <= reviewDays) return "review";
  if (daysLeft <= noticeDays) return "notice";
  return "ok";
}

const dayMs = 24 * 60 * 60 * 1000;

function utcDay(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

function isValidDate(value: string): boolean {
  if (!isoDate.test(value)) return false;
  const time = utcDay(value);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

function addDays(date: string, days: number): string {
  return new Date(utcDay(date) + days * dayMs).toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string): number {
  return Math.round((utcDay(to) - utcDay(from)) / dayMs);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
