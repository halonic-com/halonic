import type { PluginIssuesClient, PluginLogger } from "@paperclipai/plugin-sdk";
import type { GitHubQuery } from "../snapshot/graphql.ts";

/**
 * Reviewer-scope drift (HAL-18132 item 5): merge control decides approvals
 * with the reviewer scope compiled into the plugin (`reviewer-paths.ts` and
 * `routing.ts`), never with a copy loaded from `main` at run time. A build
 * older than `main`'s scope therefore decides with old paths. The pass names
 * the git blob shas the build holds, and at most once an hour compares them
 * with `main`'s, reading only the blob ids, never the files' content. A
 * difference alerts once per new version of `main`'s scope; approvals keep
 * following the built scope as a whole.
 */

/** The scope's two files, by their path from the repository's root. */
export const reviewerScopeFiles = {
  reviewerPaths: "tooling/paperclip/src/reviewer-paths.ts",
  routing: "tooling/paperclip/src/routing.ts",
} as const;

/** The git blob sha of each of the scope's files. */
export interface ScopeBlobs {
  readonly reviewerPaths: string;
  readonly routing: string;
}

/** The scope on `main`: its blobs and the commit they were read at. */
export interface MainScope extends ScopeBlobs {
  readonly commit: string;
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

/** Set by `build:plugin` (`build-options.ts`) as strings; undeclared in tests and unbuilt runs. */
declare const HALONIC_BUILT_REVIEWER_PATHS_BLOB: string | undefined;
declare const HALONIC_BUILT_ROUTING_BLOB: string | undefined;

/** The blobs the running build was made from, or undefined when it isn't a build. */
export function builtReviewerScope(): ScopeBlobs | undefined {
  if (
    typeof HALONIC_BUILT_REVIEWER_PATHS_BLOB !== "string" ||
    typeof HALONIC_BUILT_ROUTING_BLOB !== "string"
  ) {
    return undefined;
  }
  return { reviewerPaths: HALONIC_BUILT_REVIEWER_PATHS_BLOB, routing: HALONIC_BUILT_ROUTING_BLOB };
}

/** How often `main`'s scope is read. */
export const scopeCheckMinutes = 60;

/** Whether this pass asks for `main`'s scope: a build, and an hour since the last check. */
export function scopeCheckDue(
  built: ScopeBlobs | undefined,
  before: ScopeDriftState | undefined,
  now: Date,
): boolean {
  if (built === undefined) {
    return false;
  }
  return (
    before === undefined ||
    now.getTime() - Date.parse(before.checkedAt) >= scopeCheckMinutes * 60_000
  );
}

/** The blob ids on `main`, one GraphQL query; the files' content is never asked for. */
export const reviewerScopeQuery = `query ReviewerScope($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    main: ref(qualifiedName: "refs/heads/main") { target { oid } }
    reviewerPaths: object(expression: "main:${reviewerScopeFiles.reviewerPaths}") { oid }
    routing: object(expression: "main:${reviewerScopeFiles.routing}") { oid }
  }
}`;

interface ScopeAnswer {
  readonly repository?: {
    readonly main?: { readonly target?: { readonly oid?: string } } | null;
    readonly reviewerPaths?: { readonly oid?: string } | null;
    readonly routing?: { readonly oid?: string } | null;
  } | null;
}

/** `main`'s scope in `repo`; throws when a file or the branch is missing. */
export async function readMainScope(query: GitHubQuery, repo: string): Promise<MainScope> {
  const [owner = "", name = ""] = repo.split("/");
  const answer = (await query(reviewerScopeQuery, { owner, name })) as ScopeAnswer;
  const commit = answer.repository?.main?.target?.oid;
  const reviewerPaths = answer.repository?.reviewerPaths?.oid;
  const routing = answer.repository?.routing?.oid;
  if (commit === undefined || reviewerPaths === undefined || routing === undefined) {
    throw new Error(`${repo} has no main branch or no reviewer scope files on it`);
  }
  return { commit, reviewerPaths, routing };
}

const short = (sha: string) => sha.slice(0, 7);

function sameScope(built: ScopeBlobs, main: ScopeBlobs): boolean {
  return built.reviewerPaths === main.reviewerPaths && built.routing === main.routing;
}

/** The summary's part: the built blobs, and whether `main` was ahead at the last check. */
export function scopeSummary(built: ScopeBlobs | undefined, state?: ScopeDriftState): string {
  if (built === undefined) {
    return "; reviewer scope: not a build";
  }
  const blobs = `reviewer-paths.ts ${short(built.reviewerPaths)}, routing.ts ${short(built.routing)}`;
  const main = state?.main;
  const behind =
    main === undefined || sameScope(built, main) ? "" : `, behind main ${short(main.commit)}`;
  return `; reviewer scope built ${blobs}${behind}`;
}

/** The alert's comment for the reader alert task (HAL-16007). */
export function scopeAlertText(built: ScopeBlobs, main: MainScope): string {
  return [
    `Merge control: plugin reviewer scope behind main, redeploy.`,
    `Built: reviewer-paths.ts ${short(built.reviewerPaths)}, routing.ts ${short(built.routing)}.`,
    `main ${short(main.commit)}: reviewer-paths.ts ${short(main.reviewerPaths)}, routing.ts ${short(main.routing)}.`,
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
  const key = `${main.reviewerPaths}:${main.routing}`;
  const alert = before?.alerted === key ? undefined : scopeAlertText(built, main);
  return { state: { checkedAt, main, alerted: key }, alert };
}

/** What the drift step needs from the plugin context. */
export interface ScopeDriftApi {
  readonly issues: Pick<PluginIssuesClient, "createComment">;
  readonly logger: Pick<PluginLogger, "info" | "error">;
}

/**
 * The pass's drift step: the stored state and the summary's part. Runs the
 * check only when the pass asked for `main`'s scope; a failed post keeps the
 * old alert key, so the next check posts again.
 */
export async function reviewerScopeStep(
  ctx: ScopeDriftApi,
  options: {
    readonly companyId: string;
    readonly alertTask: string;
    readonly before: ScopeDriftState | undefined;
    readonly asked: boolean;
    readonly main: MainScope | undefined;
    readonly now: Date;
  },
): Promise<{ readonly kept: { readonly scopeDrift?: ScopeDriftState }; readonly summary: string }> {
  const built = builtReviewerScope();
  const { companyId, before } = options;
  if (built === undefined || !options.asked) {
    return {
      kept: before === undefined ? {} : { scopeDrift: before },
      summary: scopeSummary(built, before),
    };
  }
  const pass = scopeDriftPass(built, before, options.main, options.now);
  let state = pass.state;
  if (pass.alert !== undefined && options.alertTask === "") {
    ctx.logger.info(`Reader alert (no task set): ${pass.alert}`, { companyId });
  } else if (pass.alert !== undefined) {
    try {
      await ctx.issues.createComment(options.alertTask, pass.alert, companyId);
    } catch (error) {
      ctx.logger.error(
        `Merge control: couldn't post the reviewer scope alert: ${(error as Error).message}`,
        { companyId },
      );
      const { alerted: _new, ...rest } = state;
      state = before?.alerted === undefined ? rest : { ...rest, alerted: before.alerted };
    }
  }
  return { kept: { scopeDrift: state }, summary: scopeSummary(built, state) };
}
