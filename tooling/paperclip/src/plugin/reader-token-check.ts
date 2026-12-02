import { createHash } from "node:crypto";
import type {
  PluginIssuesClient,
  PluginLogger,
  PluginSecretsClient,
} from "@paperclipai/plugin-sdk";
import type { Fetch } from "../pr-watcher/github.ts";
import type { StateApi } from "../snapshot/store.ts";
import type { WatcherSettings } from "./job.ts";
import { type ProjectReposApi, projectRepos, watchedRepos } from "./project-repos.ts";
import {
  inspectToken,
  type TokenAnswer,
  tokenAlertText,
  tokenFindings,
  tokenUnusable,
  wellFormedToken,
} from "./reader-token.ts";
import { readSecret } from "./secret-setting.ts";

/**
 * The PR watcher's reader token, read and checked (HAL-18132 item 8). At a
 * worker's first pass, and then at most once an hour, it asks GitHub what the
 * token reaches. Each new finding alerts once on the reader alert task,
 * naming the repository or the permission and never the token; a finding
 * that clears and comes back alerts again. A token GitHub refuses, one that
 * may write, or a setting that isn't a token's form isn't used for reads, so
 * the watcher runs no pass with it. Merge control reads with the same setting
 * on its own and isn't gated by this check yet (follow-up HAL-22817).
 */

/** How often GitHub is asked about the token. */
export const tokenCheckMinutes = 60;

/** How long an unchanged token setting is fine: the host mints every 10 minutes, each valid for 1 hour. */
export const rotationMinutes = 70;

/** The worker's memory of a company's token; a new worker starts empty, so it checks at once. */
interface Seen {
  /** A SHA-256 digest of the token, so a rotation is seen without keeping the token. */
  readonly digest: string;
  /** Since when the setting has held this token, ms. */
  readonly since: number;
  /** When GitHub last answered the check, ms; missing before the first answer. */
  readonly checkedAt?: number;
  /** The digest of the token that answer was for; a new token is asked about until GitHub answers for it. */
  readonly checkedDigest?: string;
  /** The findings of that answer. */
  readonly findings: readonly string[];
  /** Its write permissions, with their repositories, for the alert's text. */
  readonly writes: Readonly<Record<string, readonly string[]>>;
}

/** Each worker's memory, by its state client: the host gives a started worker one. */
const seenBy = new WeakMap<object, Map<string, Seen>>();

/** What the check keeps between passes: the findings it last alerted on. */
interface StoredAlerts {
  readonly version: 1;
  readonly alerted: readonly string[];
}

const stateKey = (companyId: string) =>
  ({
    scopeKind: "company",
    scopeId: companyId,
    namespace: "pr-watcher",
    stateKey: "reader-token",
  }) as const;

/** What the check needs from the plugin context. */
export interface ReaderTokenApi extends StateApi, ProjectReposApi {
  readonly secrets: Pick<PluginSecretsClient, "resolve">;
  readonly issues: Pick<PluginIssuesClient, "createComment">;
  readonly logger: Pick<PluginLogger, "info" | "error">;
}

/** The pass's settings for the check. */
export interface ReaderTokenOptions {
  readonly companyId: string;
  readonly ref: Parameters<PluginSecretsClient["resolve"]>[0] | undefined;
  /** The settings' repositories; the projects' ones are added when GitHub is asked. */
  readonly configured: readonly string[];
  readonly alertTask: string;
  readonly dryRun: boolean;
  readonly fetch: Fetch;
  readonly now: Date;
}

const digestOf = (token: string) => createHash("sha256").update(token).digest("hex");

/** Every repository of the configured projects; undefined when the project list fails. */
async function requiredRepos(
  ctx: ReaderTokenApi,
  options: ReaderTokenOptions,
): Promise<string[] | undefined> {
  try {
    const byProject = await projectRepos(ctx, options.companyId);
    return [...watchedRepos(options.configured, byProject).watched];
  } catch (error) {
    ctx.logger.error(
      `PR watcher: couldn't list the projects' repositories for the token check: ${(error as Error).name}`,
      { companyId: options.companyId },
    );
    return undefined;
  }
}

/**
 * GitHub's answer, with the setting read again after a 401: a token the host
 * has just replaced is checked once more, and only a second 401 is invalid.
 */
async function askGitHub(
  ctx: ReaderTokenApi,
  options: ReaderTokenOptions,
  token: string,
): Promise<{ readonly token: string; readonly answer: TokenAnswer }> {
  const answer = await inspectToken(options.fetch, token);
  if (answer.kind !== "invalid") {
    return { token, answer };
  }
  const read = await readSecret(ctx, "PR watcher", options.ref, options.companyId, "githubToken");
  const again = read === undefined ? undefined : wellFormedToken(read);
  if (again === undefined || again === token) {
    return { token, answer };
  }
  return { token: again, answer: await inspectToken(options.fetch, again) };
}

/** What a check found, with the token it checked; undefined when there's no answer to go by. */
async function checkToken(
  ctx: ReaderTokenApi,
  options: ReaderTokenOptions,
  token: string,
): Promise<
  | { readonly token: string; readonly findings: string[]; readonly writes: Seen["writes"] }
  | undefined
> {
  const asked = await askGitHub(ctx, options, token);
  if (asked.answer.kind === "unknown") {
    ctx.logger.info(`PR watcher: couldn't check the reader token: ${asked.answer.reason}`, {
      companyId: options.companyId,
    });
    return undefined;
  }
  if (asked.answer.kind === "invalid") {
    return { token: asked.token, findings: ["invalid"], writes: {} };
  }
  // A failed project list would drop the projects' `missing:` findings, so it counts as no answer.
  const required = await requiredRepos(ctx, options);
  if (required === undefined) {
    return undefined;
  }
  return {
    token: asked.token,
    findings: tokenFindings(asked.answer, required),
    writes: asked.answer.writes,
  };
}

/** Whether GitHub is asked at this pass: first, hourly, and at once for a new token after an unusable one. */
function checkDue(before: Seen | undefined, digest: string, now: number): boolean {
  if (before?.checkedAt === undefined || now - before.checkedAt >= tokenCheckMinutes * 60_000) {
    return true;
  }
  return tokenUnusable(before.findings) !== undefined && digest !== before.checkedDigest;
}

/**
 * The worker's memory after this pass's read of the setting, and GitHub's
 * answer when one is due. A setting that isn't a token's form is never sent:
 * Node would refuse the request and quote the header in its error.
 */
async function seenNow(
  ctx: ReaderTokenApi,
  options: ReaderTokenOptions,
  read: string,
): Promise<{ readonly token: string | undefined; readonly seen: Seen }> {
  const memory = seenBy.get(ctx.state) ?? new Map<string, Seen>();
  seenBy.set(ctx.state, memory);
  const now = options.now.getTime();
  const before = memory.get(options.companyId);
  const token = wellFormedToken(read);
  let used = token ?? read;
  let seen: Seen = before ?? { digest: digestOf(used), since: now, findings: [], writes: {} };
  if (token === undefined) {
    // The finding belongs to this setting, so a well-formed one after it reads as not checked yet.
    seen = {
      digest: seen.digest,
      since: seen.since,
      checkedDigest: digestOf(read),
      findings: ["malformed"],
      writes: {},
    };
  } else if (checkDue(before, digestOf(token), now)) {
    // No answer to go by leaves the last findings, and the next pass asks again.
    const checked = await checkToken(ctx, options, token);
    if (checked !== undefined) {
      used = checked.token;
      seen = {
        ...seen,
        checkedAt: now,
        checkedDigest: digestOf(used),
        findings: checked.findings,
        writes: checked.writes,
      };
    }
  }
  const digest = digestOf(used);
  if (digest !== seen.digest) {
    seen = { ...seen, digest, since: now };
  }
  memory.set(options.companyId, seen);
  return { token: token === undefined ? undefined : used, seen };
}

/** The findings this pass reports: the last answer's, and a setting not rotated for too long. */
function findingsOf(seen: Seen, now: Date): string[] {
  const stale = now.getTime() - seen.since > rotationMinutes * 60_000;
  return [
    ...seen.findings,
    ...(stale ? [`not-rotated:${new Date(seen.since).toISOString()}`] : []),
  ];
}

/**
 * Saves the findings as alerted, then posts each new one; a failed post saves
 * the old ones and those already posted back, so the next pass posts only the
 * rest again. Nothing it logs or posts holds the token.
 */
async function alertNew(
  ctx: ReaderTokenApi,
  options: ReaderTokenOptions,
  findings: readonly string[],
  writes: Seen["writes"],
): Promise<void> {
  const { companyId } = options;
  const stored = (await ctx.state.get(stateKey(companyId))) as StoredAlerts | null;
  const before = stored?.version === 1 ? stored.alerted : [];
  const fresh = findings.filter((finding) => !before.includes(finding));
  if (fresh.length === 0 && findings.length === before.length) {
    return;
  }
  await ctx.state.set(stateKey(companyId), { version: 1, alerted: findings });
  const posted: string[] = [];
  for (const finding of fresh) {
    const text = tokenAlertText(finding, writes);
    if (options.dryRun || options.alertTask === "") {
      ctx.logger.info(`Reader alert (${options.dryRun ? "dry run" : "no task set"}): ${text}`, {
        companyId,
      });
      continue;
    }
    try {
      await ctx.issues.createComment(options.alertTask, text, companyId);
      posted.push(finding);
    } catch (error) {
      ctx.logger.error(
        `PR watcher: couldn't post the reader token alert: ${(error as Error).name}`,
        { companyId },
      );
      await ctx.state.set(stateKey(companyId), { version: 1, alerted: [...before, ...posted] });
      return;
    }
  }
}

/** Why the pass runs nothing: the token's finding, or a new token GitHub hasn't answered for yet. */
function unusableText(unusable: string, seen: Seen): string {
  if (seen.checkedDigest !== undefined && seen.checkedDigest !== seen.digest) {
    return `the reader token isn't checked yet; the one before it was ${unusable}`;
  }
  return `the reader token is ${unusable}`;
}

/**
 * The reader token for this pass, checked; undefined when the setting can't
 * be read (reported once per start) or the token mustn't be used for reads.
 */
export async function checkedReaderToken(
  ctx: ReaderTokenApi,
  options: ReaderTokenOptions,
): Promise<string | undefined> {
  const read = await readSecret(ctx, "PR watcher", options.ref, options.companyId, "githubToken");
  if (read === undefined) {
    return undefined;
  }
  const { token, seen } = await seenNow(ctx, options, read);
  const findings = findingsOf(seen, options.now);
  await alertNew(ctx, options, findings, seen.writes);
  const unusable = tokenUnusable(findings);
  if (unusable !== undefined) {
    ctx.logger.error(`PR watcher: ${unusableText(unusable, seen)}; it runs no pass with it.`, {
      companyId: options.companyId,
    });
    return undefined;
  }
  return token;
}

/** The check's options from the watcher's settings, on the pass's GitHub fetch. */
export function watcherTokenOptions(
  settings: Pick<WatcherSettings, "token" | "repos" | "watchers">,
  companyId: string,
  fetch: Fetch,
  now: Date,
): ReaderTokenOptions {
  return {
    companyId,
    ref: settings.token,
    configured: settings.repos,
    alertTask: settings.watchers.tasks.readerAlertTask,
    dryRun: settings.watchers.dryRun,
    fetch,
    now,
  };
}
