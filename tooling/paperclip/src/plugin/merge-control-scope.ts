import type { PluginIssuesClient, PluginLogger } from "@paperclipai/plugin-sdk";
import type { GitHubQuery } from "../snapshot/graphql.ts";

/**
 * Reviewer-scope drift (HAL-18132 item 5): merge control decides approvals
 * with the reviewer scope compiled into the plugin (`reviewer-paths.ts` and
 * every file it imports), never with a copy loaded from `main` at run time.
 * A build older than `main`'s scope therefore decides with old paths. The
 * pass names the git blob shas the build holds, and at most once an hour
 * compares them with `main`'s, reading only the blob ids, never the files'
 * content. A difference alerts once per new version of `main`'s scope;
 * approvals keep following the built scope as a whole.
 */

/** Where the scope's files are, from the repository's root. */
export const reviewerScopeRoot = "tooling/paperclip/src/";

/** The git blob sha of each of the scope's files, by its path under `reviewerScopeRoot`. */
export type ScopeBlobs = Readonly<Record<string, string>>;

/** The scope on `main`: the commit it was read at, and each file's blob, null when it's gone. */
export interface MainScope {
  readonly commit: string;
  readonly blobs: Readonly<Record<string, string | null>>;
}

/** What the pass keeps between passes. */
export interface ScopeDriftState {
  /** When `main`'s scope was last asked for, ISO. */
  readonly checkedAt: string;
  /** `main`'s scope at that check; missing when the read failed. */
  readonly main?: MainScope;
  /** The key of `main`'s scope last alerted on; cleared once the build matches again. */
  readonly alerted?: string;
}

/** Set by `build:plugin` (`build-options.ts`) as the blobs' JSON; undeclared in tests and unbuilt runs. */
declare const HALONIC_BUILT_REVIEWER_SCOPE: string | undefined;

/** The blobs the running build was made from, or undefined when it isn't a build. */
export function builtReviewerScope(): ScopeBlobs | undefined {
  if (typeof HALONIC_BUILT_REVIEWER_SCOPE !== "string") {
    return undefined;
  }
  return JSON.parse(HALONIC_BUILT_REVIEWER_SCOPE) as ScopeBlobs;
}

/** How often `main`'s scope is read. */
export const scopeCheckMinutes = 60;

/**
 * Whether this pass asks for `main`'s scope: a build, and an hour since the
 * last check. A `checkedAt` that doesn't parse counts as due.
 */
export function scopeCheckDue(
  built: ScopeBlobs | undefined,
  before: ScopeDriftState | undefined,
  now: Date,
): boolean {
  if (built === undefined) {
    return false;
  }
  const elapsed = now.getTime() - Date.parse(before?.checkedAt ?? "");
  return !(elapsed < scopeCheckMinutes * 60_000);
}

/** The built scope's files when this pass asks for `main`'s scope, else undefined. */
export function scopeFilesDue(
  before: ScopeDriftState | undefined,
  now: Date,
): readonly string[] | undefined {
  const built = builtReviewerScope();
  return built !== undefined && scopeCheckDue(built, before, now) ? Object.keys(built) : undefined;
}

/** The blob ids of `files` on `main`, one GraphQL query; the files' content is never asked for. */
export function reviewerScopeQuery(files: readonly string[]): string {
  const objects = files.map(
    (file, index) =>
      `    f${index}: object(expression: "main:${reviewerScopeRoot}${file}") { oid }`,
  );
  return [
    "query ReviewerScope($owner: String!, $name: String!) {",
    "  repository(owner: $owner, name: $name) {",
    '    main: ref(qualifiedName: "refs/heads/main") { target { oid } }',
    ...objects,
    "  }",
    "}",
  ].join("\n");
}

type ScopeAnswer = {
  readonly repository?:
    | ({ readonly main?: { readonly target?: { readonly oid?: string } } | null } & Record<
        string,
        { readonly oid?: string } | null | undefined
      >)
    | null;
};

/**
 * `main`'s scope in `repo`. A file missing on `main` is a null blob, so a
 * moved file counts as a difference; a missing `main` throws.
 */
export async function readMainScope(
  query: GitHubQuery,
  repo: string,
  files: readonly string[],
): Promise<MainScope> {
  const [owner = "", name = ""] = repo.split("/");
  const answer = (await query(reviewerScopeQuery(files), { owner, name })) as ScopeAnswer;
  const commit = answer.repository?.main?.target?.oid;
  if (commit === undefined) {
    throw new Error(`${repo} has no main branch`);
  }
  const blobs = Object.fromEntries(
    files.map((file, index) => [file, answer.repository?.[`f${index}`]?.oid ?? null]),
  );
  return { commit, blobs };
}

/** `main`'s scope, or undefined with an info line when the read fails; the pass decides either way. */
export async function mainScopeOrNone(
  logger: Pick<PluginLogger, "info">,
  companyId: string,
  read: () => Promise<MainScope>,
): Promise<MainScope | undefined> {
  try {
    return await read();
  } catch (error) {
    logger.info(`Merge control: couldn't read main's reviewer scope: ${(error as Error).message}`, {
      companyId,
    });
    return undefined;
  }
}

const short = (sha: string | null) => (sha === null ? "missing" : sha.slice(0, 7));

const blobList = (blobs: Readonly<Record<string, string | null>>) =>
  Object.entries(blobs)
    .map(([file, sha]) => `${file} ${short(sha)}`)
    .join(", ");

/** The alert key: full shas, so two scope versions sharing a 7-character prefix still alert. */
const scopeKey = (blobs: Readonly<Record<string, string | null>>) =>
  Object.entries(blobs)
    .map(([file, sha]) => `${file} ${sha ?? "missing"}`)
    .join(", ");

function sameScope(built: ScopeBlobs, main: MainScope): boolean {
  const files = Object.keys(built);
  return (
    files.length === Object.keys(main.blobs).length &&
    files.every((file) => main.blobs[file] === built[file])
  );
}

/** The summary's part: the built blobs, and whether `main` was ahead at the last check. */
export function scopeSummary(built: ScopeBlobs | undefined, state?: ScopeDriftState): string {
  if (built === undefined) {
    return "; reviewer scope: not a build";
  }
  const main = state?.main;
  const behind =
    main === undefined || sameScope(built, main) ? "" : `, behind main ${short(main.commit)}`;
  return `; reviewer scope built ${blobList(built)}${behind}`;
}

/** The alert's comment for the reader alert task (HAL-16007). */
export function scopeAlertText(built: ScopeBlobs, main: MainScope): string {
  return [
    `Merge control: plugin reviewer scope behind main, redeploy.`,
    `Built: ${blobList(built)}.`,
    `main ${short(main.commit)}: ${blobList(main.blobs)}.`,
    "Approvals keep following the built scope until the plugin is redeployed.",
  ].join("\n");
}

/**
 * The state after a check, and the alert to post, if any: one per new
 * version of `main`'s scope that differs from the build. A failed read
 * (`main` undefined) keeps the last result and waits for the next hour.
 */
export function scopeDriftPass(
  built: ScopeBlobs,
  before: ScopeDriftState | undefined,
  main: MainScope | undefined,
  now: Date,
): { readonly state: ScopeDriftState; readonly alert: string | undefined } {
  const checkedAt = now.toISOString();
  if (main === undefined) {
    return { state: { ...before, checkedAt }, alert: undefined };
  }
  if (sameScope(built, main)) {
    return { state: { checkedAt, main }, alert: undefined };
  }
  const key = scopeKey(main.blobs);
  const alert = before?.alerted === key ? undefined : scopeAlertText(built, main);
  return { state: { checkedAt, main, alerted: key }, alert };
}

/** What the drift step needs from the plugin context. */
export interface ScopeDriftApi {
  readonly issues: Pick<PluginIssuesClient, "createComment">;
  readonly logger: Pick<PluginLogger, "info" | "error">;
}

/** The drift check's result: the state to save, the summary's part, and the alert to post after the save. */
export interface ScopeCheck {
  readonly kept: { readonly scopeDrift?: ScopeDriftState };
  readonly summary: string;
  /**
   * Saves `kept` through `save`, then posts the alert, if any, so a later
   * throw can't lose the alert key and post again. A failed post saves the
   * old key back, so the next check posts again.
   */
  readonly saveThenPost: (save: (kept: ScopeCheck["kept"]) => Promise<void>) => Promise<void>;
}

/** The pass's drift check; it runs only when the pass asked for `main`'s scope. */
export function reviewerScopeCheck(
  ctx: ScopeDriftApi,
  options: {
    readonly companyId: string;
    readonly alertTask: string;
    readonly before: ScopeDriftState | undefined;
    readonly asked: boolean;
    readonly main: MainScope | undefined;
    readonly now: Date;
  },
): ScopeCheck {
  const built = builtReviewerScope();
  const { companyId, before } = options;
  if (built === undefined || !options.asked) {
    return {
      kept: before === undefined ? {} : { scopeDrift: before },
      summary: scopeSummary(built, before),
      saveThenPost: async (save) => await save(before === undefined ? {} : { scopeDrift: before }),
    };
  }
  const { state, alert } = scopeDriftPass(built, before, options.main, options.now);
  const saveThenPost = async (save: (kept: ScopeCheck["kept"]) => Promise<void>) => {
    await save({ scopeDrift: state });
    if (alert === undefined) {
      return;
    }
    if (options.alertTask === "") {
      ctx.logger.info(`Reader alert (no task set): ${alert}`, { companyId });
      return;
    }
    try {
      await ctx.issues.createComment(options.alertTask, alert, companyId);
    } catch (error) {
      ctx.logger.error(
        `Merge control: couldn't post the reviewer scope alert: ${(error as Error).message}`,
        { companyId },
      );
      const { alerted: _new, ...rest } = state;
      await save({
        scopeDrift: before?.alerted === undefined ? rest : { ...rest, alerted: before.alerted },
      });
    }
  };
  return { kept: { scopeDrift: state }, summary: scopeSummary(built, state), saveThenPost };
}
