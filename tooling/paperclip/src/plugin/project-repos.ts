import type {
  PluginIssuesClient,
  PluginLogger,
  PluginProjectsClient,
} from "@paperclipai/plugin-sdk";
import type { GitHubQuery } from "../snapshot/graphql.ts";
import { type CheckFallback, takeSnapshot } from "../snapshot/read.ts";
import type { GitHubTokenKind, Snapshot } from "../snapshot/shape.ts";
import type { StateApi } from "../snapshot/store.ts";

/**
 * The PR watcher covers every project's repository, not a fixed list
 * (`other-prs`, HAL-18281): 11 projects had no watcher, which missed #5559.
 * The repositories come from each project's workspaces in Paperclip, after
 * the ones the settings name, and only under an owner the settings name. A repository the read-only App's token doesn't
 * reach isn't in the `halonic-pr-reader` installation: it is reported once
 * on the reader alert task for the board to add, tried again only every
 * `retryHours`, and listed in the snapshot's `unreadRepos` so its pull
 * requests count as unknown, never as none. The plugin never creates a
 * repository or changes a ruleset.
 */

/** How long a repository the token didn't reach is left out before the next try. */
export const retryHours = 6;

/** The part of the plugin context project discovery uses. */
export interface ProjectReposApi {
  readonly projects: Pick<PluginProjectsClient, "list" | "listWorkspaces">;
}

/** How many projects one list call asks for. */
const pageSize = 100;

/** `owner/name` of a GitHub repository url (https or ssh, with or without `.git`); undefined for anything else. */
export function repoOfUrl(url: string | null | undefined): string | undefined {
  const match =
    /^(?:https:\/\/github\.com\/|git@github\.com:)([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(
      url?.trim() ?? "",
    );
  const [owner, name] = [match?.[1], match?.[2]];
  return owner === undefined || name === undefined || [owner, name].includes("..")
    ? undefined
    : `${owner}/${name}`;
}

/** Project id → the GitHub repositories of its workspaces. */
export type ProjectRepos = ReadonlyMap<string, readonly string[]>;

/**
 * Every project's GitHub repositories, page by page. It stops at a short
 * page, or at one that adds no project it hasn't seen (a host that ignores
 * `offset` would otherwise repeat the first page forever).
 */
export async function projectRepos(ctx: ProjectReposApi, companyId: string): Promise<ProjectRepos> {
  const found = new Map<string, string[]>();
  for (let offset = 0; ; offset += pageSize) {
    const page = await ctx.projects.list({ companyId, limit: pageSize, offset });
    const fresh = page.filter((project) => !found.has(project.id));
    for (const project of fresh) {
      const workspaces = await ctx.projects.listWorkspaces(project.id, companyId);
      const repos = workspaces.flatMap((workspace) => repoOfUrl(workspace.repoUrl) ?? []);
      found.set(project.id, [...new Set(repos)]);
    }
    if (page.length < pageSize || fresh.length === 0) {
      return found;
    }
  }
}

/**
 * The repositories a pass watches: the settings' first, in their order, then
 * every project's not named there whose owner is one of the settings' owners.
 * Anyone can point a project at any repository, and the watcher trusts a
 * watched repository's merges and checks, so one under another owner is
 * left out (`foreign`) and never read.
 */
export function watchedRepos(
  configured: readonly string[],
  byProject: ProjectRepos,
): { readonly watched: readonly string[]; readonly foreign: readonly string[] } {
  const ownerOf = (repo: string) => repo.split("/")[0]?.toLowerCase() ?? "";
  const owners = new Set(configured.map(ownerOf));
  const watched = [...configured];
  const foreign: string[] = [];
  const seen = new Set(configured.map((repo) => repo.toLowerCase()));
  for (const repo of [...byProject.values()].flat().toSorted()) {
    if (!seen.has(repo.toLowerCase())) {
      seen.add(repo.toLowerCase());
      (owners.has(ownerOf(repo)) ? watched : foreign).push(repo);
    }
  }
  return { watched, foreign };
}

/** What the reader alert keeps between passes: each unread repository, since when and when it was last tried. */
export interface ReaderAlertState {
  readonly version: 1;
  readonly unread: Readonly<Record<string, { readonly since: string; readonly triedAt: string }>>;
}

export const emptyReaderAlert: ReaderAlertState = { version: 1, unread: {} };

/** The repositories to leave out of this pass: unread ones tried less than `retryHours` ago. */
export function leftOut(before: ReaderAlertState, repos: readonly string[], now: Date): string[] {
  return repos.filter((repo) => {
    const tried = before.unread[repo]?.triedAt;
    return tried !== undefined && now.getTime() - Date.parse(tried) < retryHours * 3_600_000;
  });
}

/**
 * The state after a pass and the repositories to alert on: an unread one
 * not unread before. A repository read again is dropped, so losing it later
 * alerts again; one left out this pass stays as it was.
 */
export function readerAlertPass(
  before: ReaderAlertState,
  pass: {
    readonly tried: readonly string[];
    readonly unread: readonly string[];
    readonly now: Date;
  },
): { readonly alerts: readonly string[]; readonly state: ReaderAlertState } {
  const at = pass.now.toISOString();
  const unread: Record<string, { since: string; triedAt: string }> = { ...before.unread };
  const alerts: string[] = [];
  for (const repo of pass.tried) {
    if (!pass.unread.includes(repo)) {
      delete unread[repo];
    } else if (unread[repo] === undefined) {
      unread[repo] = { since: at, triedAt: at };
      alerts.push(repo);
    } else {
      unread[repo] = { ...unread[repo], triedAt: at };
    }
  }
  return { alerts, state: { version: 1, unread } };
}

/** The alert's comment for the reader alert task. */
export function readerAlertText(repo: string): string {
  return `PR watcher: repo ${repo} not in the reader App's installation: the board adds it. Its pull requests are unknown until then; the watcher tries it again every ${retryHours} hours and doesn't report it again.`;
}

const stateKey = (companyId: string) =>
  ({
    scopeKind: "company",
    scopeId: companyId,
    namespace: "pr-watcher",
    stateKey: "reader-alert",
  }) as const;

/** What taking the watched snapshot needs. */
export interface WatchedSnapshotApi extends ProjectReposApi, StateApi {
  readonly issues: Pick<PluginIssuesClient, "createComment">;
  readonly logger: Pick<PluginLogger, "info" | "error">;
}

/**
 * The pass's snapshot of the settings' repositories and every project's,
 * with the unread ones in `unreadRepos`, and each project's repositories for
 * the rules that need them. A project list that fails is logged, and the
 * pass watches the settings' repositories alone.
 */
export async function takeWatchedSnapshot(
  ctx: WatchedSnapshotApi,
  options: {
    readonly companyId: string;
    readonly configured: readonly string[];
    readonly alertTask: string;
    readonly dryRun: boolean;
    readonly query: GitHubQuery;
    readonly fallback: CheckFallback;
    readonly token: GitHubTokenKind;
    readonly now: Date;
  },
): Promise<{ readonly snapshot: Snapshot; readonly byProject: ProjectRepos }> {
  const { companyId, now } = options;
  const byProject = await projectRepos(ctx, companyId).catch((error: unknown) => {
    ctx.logger.error(
      `PR watcher: couldn't list the projects' repositories: ${(error as Error).message}`,
      { companyId },
    );
    return new Map<string, string[]>();
  });
  const stored = (await ctx.state.get(stateKey(companyId))) as ReaderAlertState | null;
  const before = stored?.version === 1 ? stored : emptyReaderAlert;
  const { watched: repos, foreign } = watchedRepos(options.configured, byProject);
  for (const repo of foreign) {
    ctx.logger.info(
      `PR watcher: left ${repo} out, its owner isn't one of the settings' repositories' owners`,
      { companyId },
    );
  }
  const skipped = leftOut(before, repos, now);
  const tried = repos.filter((repo) => !skipped.includes(repo));
  const unread: string[] = [];
  const taken = await takeSnapshot({
    token: options.token,
    query: options.query,
    repos: tried,
    now,
    fallback: options.fallback,
    unread: (repo, reason) => {
      unread.push(repo);
      ctx.logger.error(`PR watcher: left ${repo} out, the token doesn't reach it: ${reason}`, {
        companyId,
      });
    },
  });
  const pass = readerAlertPass(before, { tried, unread, now });
  for (const repo of pass.alerts) {
    if (options.dryRun || options.alertTask === "") {
      ctx.logger.info(
        `Reader alert (${options.dryRun ? "dry run" : "no task set"}): ${readerAlertText(repo)}`,
        { companyId },
      );
    } else {
      await ctx.issues.createComment(options.alertTask, readerAlertText(repo), companyId);
    }
  }
  // A failed save only means the next pass may alert again; the snapshot is still good.
  await ctx.state.set(stateKey(companyId), pass.state).catch((error: unknown) => {
    ctx.logger.error(`PR watcher: couldn't save the reader alerts: ${(error as Error).message}`, {
      companyId,
    });
  });
  return { snapshot: { ...taken, unreadRepos: [...skipped, ...unread] }, byProject };
}
