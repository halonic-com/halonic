/**
 * A repo's opt-in to the CI fast-path patterns (HAL-17911): the file
 * `.github/ci-fast-path.json`. Each pattern is on when its section is there.
 * Halonic runs all three since HAL-17892, HAL-17896 and HAL-17908.
 */

export const OPTIONS_PATH = ".github/ci-fast-path.json";

/** The job keys every pattern refers to. */
export interface JobKeys {
  /** The job that works out what changed; every other job waits for it. */
  readonly changes: string;
  /** The one job a branch rule requires; it needs every other job. */
  readonly ciOk: string;
  /** The job that cancels a run on its first failure, if the repo has one. */
  readonly failFast?: string;
}

/** Pattern 1: checks that read only files run in an early job. */
export interface EarlyChecks {
  readonly job: string;
  /** The command the job runs in the merge base's checkout. */
  readonly command: string;
}

/** Pattern 2: a push that only signs a note reuses the previous head's run. */
export interface SignatureReuse {
  readonly job: string;
  /** The note's path; `{headRef}` stands for the pull request's branch. */
  readonly note: string;
  /** Every added or removed line of the note must match this pattern. */
  readonly line: string;
  /** The heavy jobs that skip on a reuse. */
  readonly skips: readonly string[];
  /** The jobs that may have failed in the reused run (the note's own checks). */
  readonly mayFail: readonly string[];
}

/** Pattern 3: merge groups and pushes build in fewer shards than pull requests. */
export interface QueueShards {
  /** The build job whose matrix picks the list. */
  readonly job: string;
  /** The workflow env list pull requests build in, one `<name> <selectors>` per line. */
  readonly pullRequestList: string;
  /** The shorter list for everything else, joining whole pull-request shards. */
  readonly queueList: string;
}

export interface FastPathOptions {
  readonly workflow: string;
  readonly jobs: JobKeys;
  readonly earlyChecks?: EarlyChecks;
  readonly signatureReuse?: SignatureReuse;
  readonly queueShards?: QueueShards;
}

export type ParsedOptions =
  | { readonly ok: true; readonly options: FastPathOptions }
  | { readonly ok: false; readonly errors: readonly string[] };

type Fields = Record<string, unknown>;

function isFields(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Reads one object's fields, collecting an error for each wrong one. */
class Reader {
  readonly errors: string[] = [];

  section(fields: Fields, key: string, required: boolean): Fields | undefined {
    const value = fields[key];
    if (value === undefined && !required) return undefined;
    if (!isFields(value)) {
      this.errors.push(`${key} must be an object.`);
      return undefined;
    }
    return value;
  }

  text(fields: Fields, where: string, key: string, fallback?: string): string {
    const value = fields[key] ?? fallback;
    if (typeof value === "string" && value.trim() !== "") return value;
    this.errors.push(`${where}.${key} must be a non-empty string.`);
    return "";
  }

  optionalText(fields: Fields, where: string, key: string): string | undefined {
    return fields[key] === undefined ? undefined : this.text(fields, where, key);
  }

  list(fields: Fields, where: string, key: string): readonly string[] {
    const value = fields[key] ?? [];
    if (Array.isArray(value) && value.every((item) => typeof item === "string" && item !== "")) {
      return value;
    }
    this.errors.push(`${where}.${key} must be a list of job keys.`);
    return [];
  }

  /** A top-level path inside the repo: relative, with no `..` part, so a reader never leaves the root. */
  repoPath(fields: Fields, key: string, fallback: string): string {
    const value = fields[key] ?? fallback;
    if (typeof value !== "string" || value.trim() === "") {
      this.errors.push(`${key} must be a non-empty string.`);
      return "";
    }
    const parts = value.split(/[\\/]/);
    if (/^([\\/]|[A-Za-z]:)/.test(value) || parts.includes("..")) {
      this.errors.push(`${key} must be a path inside the repo, without .. (it is ${value}).`);
    }
    return value;
  }

  pattern(fields: Fields, where: string, key: string): string {
    const value = this.text(fields, where, key);
    try {
      new RegExp(value);
    } catch {
      this.errors.push(`${where}.${key} isn't a valid regular expression.`);
    }
    return value;
  }
}

/** Checks the opt-in file's JSON; unknown keys are errors, so a typo never turns a pattern off. */
export function parseOptions(json: unknown): ParsedOptions {
  if (!isFields(json)) return { ok: false, errors: ["The file must hold one JSON object."] };
  const read = new Reader();
  const known = ["workflow", "jobs", "earlyChecks", "signatureReuse", "queueShards"];
  for (const key of Object.keys(json)) {
    if (!known.includes(key)) read.errors.push(`Unknown key ${key}.`);
  }
  const jobs = read.section(json, "jobs", true) ?? {};
  const options: {
    -readonly [K in keyof FastPathOptions]: FastPathOptions[K];
  } = {
    workflow: read.repoPath(json, "workflow", ".github/workflows/ci.yml"),
    jobs: {
      changes: read.text(jobs, "jobs", "changes"),
      ciOk: read.text(jobs, "jobs", "ciOk"),
      ...optional("failFast", read.optionalText(jobs, "jobs", "failFast")),
    },
  };
  const early = read.section(json, "earlyChecks", false);
  if (early) {
    options.earlyChecks = {
      job: read.text(early, "earlyChecks", "job"),
      command: read.text(early, "earlyChecks", "command"),
    };
  }
  const reuse = read.section(json, "signatureReuse", false);
  if (reuse) {
    options.signatureReuse = {
      job: read.text(reuse, "signatureReuse", "job"),
      note: read.text(reuse, "signatureReuse", "note"),
      line: read.pattern(reuse, "signatureReuse", "line"),
      skips: read.list(reuse, "signatureReuse", "skips"),
      mayFail: read.list(reuse, "signatureReuse", "mayFail"),
    };
  }
  const shards = read.section(json, "queueShards", false);
  if (shards) {
    options.queueShards = {
      job: read.text(shards, "queueShards", "job", "build"),
      pullRequestList: read.text(shards, "queueShards", "pullRequestList"),
      queueList: read.text(shards, "queueShards", "queueList"),
    };
  }
  return read.errors.length > 0 ? { ok: false, errors: read.errors } : { ok: true, options };
}

function optional<K extends string, V>(key: K, value: V | undefined): { [P in K]?: V } {
  return (value === undefined ? {} : { [key]: value }) as { [P in K]?: V };
}
