import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, test } from "vitest";
import { discoverPulls } from "../pr-watcher/discover.ts";
import type { GitHubQuery } from "../snapshot/graphql.ts";
import { fakeHost, fakeJobContext } from "./fake-host.test-helper.ts";
import {
  emptyReaderAlert,
  leftOut,
  type ProjectReposApi,
  projectRepos,
  readerAlertPass,
  repoOfUrl,
  retryHours,
  takeWatchedSnapshot,
  watchedRepos,
} from "./project-repos.ts";

const now = new Date("2026-11-29T08:00:00Z");
const hour = 3_600_000;
const noPulls = { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] };

/** A pull request merged an hour ago on `branch` in `repo`, as GraphQL lists closed ones. */
function mergedOn(repo: string, number: number, branch: string) {
  return {
    number,
    url: `https://github.com/${repo}/pull/${number}`,
    state: "MERGED",
    updatedAt: new Date(now.getTime() - hour).toISOString(),
    mergedAt: new Date(now.getTime() - hour).toISOString(),
    headRefName: branch,
    headRefOid: "c0f13fae92570e7a349ca2c9b2d74b057a8808e5",
    baseRefName: "main",
    headRepository: { nameWithOwner: repo },
    mergeCommit: { oid: "ebcd1fab9b028303a9c73e882b58b2811f9c4beb" },
  };
}

/**
 * GitHub's GraphQL for these repositories: no open pull requests, the given
 * closed ones, and GitHub's own error for a repository missing from `closed`,
 * the way the reader's token sees a repository outside its installation.
 */
function gitHub(closed: Record<string, readonly unknown[]>) {
  const asked: string[] = [];
  const query: GitHubQuery = async (document, variables) => {
    const repo = `${String(variables?.["owner"])}/${String(variables?.["name"])}`;
    asked.push(repo);
    const pulls = closed[repo];
    if (pulls === undefined) {
      throw new Error(`GitHub GraphQL: Could not resolve to a Repository with the name '${repo}'.`);
    }
    return /query ClosedPulls/.test(document)
      ? { repository: { pullRequests: { ...noPulls, nodes: pulls } } }
      : { repository: { defaultBranchRef: { name: "main" }, pullRequests: noPulls } };
  };
  return { query, asked };
}

/** A job context with these projects' workspace urls, and the snapshot options for `query`. */
function setup(
  projects: Record<string, readonly string[]>,
  query: GitHubQuery,
  alertTask = "task-reader",
) {
  const { host, writes } = fakeHost([]);
  const job = fakeJobContext({ host, configs: { acme: {} }, answers: {}, projects });
  const options = {
    companyId: "acme",
    configured: ["acme/tools"],
    alertTask,
    dryRun: false,
    query,
    fallback: async () => "missing" as const,
    token: "shared" as const,
  };
  return { ctx: job.ctx, writes, options };
}

verifies("paperclip.pr-watcher-all-projects", () => {
  describe("project repositories", () => {
    test("reads owner/name from a workspace's GitHub url, and nothing else", () => {
      expect(repoOfUrl("https://github.com/acme/website.git")).toBe("acme/website");
      expect(repoOfUrl("https://github.com/acme/website/")).toBe("acme/website");
      expect(repoOfUrl("git@github.com:acme/website.git")).toBe("acme/website");
      expect(repoOfUrl("https://gitlab.com/acme/website")).toBeUndefined();
      expect(repoOfUrl("https://github.com/acme/../secrets")).toBeUndefined();
      expect(repoOfUrl(null)).toBeUndefined();
    });

    test("watches the settings' repositories first, then every project's once", () => {
      const byProject = new Map([
        ["p1", ["acme/website", "ACME/tools"]],
        ["p2", ["acme/docs"]],
      ]);
      expect(watchedRepos(["acme/tools"], byProject)).toEqual({
        watched: ["acme/tools", "acme/docs", "acme/website"],
        foreign: [],
      });
    });

    test("never reads a project repository under an owner the settings don't name", async () => {
      const github = gitHub({ "acme/tools": [] });
      const { ctx, writes, options } = setup(
        { web: ["https://github.com/other/website", "https://github.com/ACME/docs"] },
        github.query,
      );
      expect(watchedRepos(["acme/tools"], new Map([["web", ["other/website"]]])).foreign).toEqual([
        "other/website",
      ]);
      const { snapshot } = await takeWatchedSnapshot(ctx, { ...options, now });
      expect(github.asked).not.toContain("other/website");
      expect(snapshot.repos.map((repo) => repo.repo)).not.toContain("other/website");
      expect(snapshot.unreadRepos).not.toContain("other/website");
      // ACME/docs is under the settings' owner, not case-sensitive: read, and alerted as unreachable.
      expect(github.asked).toContain("ACME/docs");
      expect(writes.map((write) => (write.kind === "comment" ? write.body : ""))).toEqual([
        expect.stringContaining("repo ACME/docs not in"),
      ]);
    });

    test("stops listing projects when a page adds none it hasn't seen", async () => {
      const page = Array.from({ length: 100 }, (_, index) => ({ id: `p${index}` }));
      let calls = 0;
      const ctx = {
        projects: {
          // A host that ignores `offset` and gives the first page every time.
          list: async () => {
            calls += 1;
            return page;
          },
          listWorkspaces: async () => [],
        },
      } as unknown as ProjectReposApi;
      expect((await projectRepos(ctx, "acme")).size).toBe(100);
      expect(calls).toBe(2);
    });

    // job.test.ts takes this through the job: the task of such a pull request is marked done.
    test("finds a pull request on <agent>/HAL-<n>-x in a project outside the settings' list", async () => {
      const github = gitHub({
        "acme/tools": [],
        "acme/website": [mergedOn("acme/website", 12, "mateo/HAL-77-x")],
      });
      const { ctx, options } = setup({ web: ["https://github.com/acme/website"] }, github.query);
      const { snapshot, byProject } = await takeWatchedSnapshot(ctx, { ...options, now });
      expect(github.asked).toContain("acme/website");
      expect(byProject.get("web")).toEqual(["acme/website"]);
      expect(discoverPulls(snapshot).get("HAL-77")).toEqual([
        { repo: "acme/website", number: 12, branch: "mateo/HAL-77-x" },
      ]);
      expect(snapshot.unreadRepos).toEqual([]);
    });

    test("alerts once for a project repository the reader can't reach, and never takes it for no pull requests", async () => {
      const github = gitHub({ "acme/tools": [] });
      const { ctx, writes, options } = setup(
        { secret: ["https://github.com/acme/secret"] },
        github.query,
      );
      const first = await takeWatchedSnapshot(ctx, { ...options, now });
      const second = await takeWatchedSnapshot(ctx, {
        ...options,
        now: new Date(now.getTime() + 10 * 60_000),
      });
      const alerts = writes.filter((write) => write.kind === "comment");
      expect(alerts).toEqual([
        {
          kind: "comment",
          issueId: "task-reader",
          body: expect.stringContaining(
            "repo acme/secret not in the reader App's installation: the board adds it",
          ),
        },
      ]);
      // The second pass doesn't ask GitHub again, and both list it as unread, not empty.
      expect(github.asked.filter((repo) => repo === "acme/secret")).toHaveLength(1);
      for (const { snapshot } of [first, second]) {
        expect(snapshot.unreadRepos).toEqual(["acme/secret"]);
        expect(snapshot.repos.map((repo) => repo.repo)).toEqual(["acme/tools"]);
      }
    });
  });

  describe("reader alert", () => {
    test("tries an unread repository again only after the retry time, and alerts again only after it was read", () => {
      const first = readerAlertPass(emptyReaderAlert, {
        tried: ["acme/secret"],
        unread: ["acme/secret"],
        now,
      });
      expect(first.alerts).toEqual(["acme/secret"]);
      expect(leftOut(first.state, ["acme/secret"], new Date(now.getTime() + hour))).toEqual([
        "acme/secret",
      ]);
      const retry = new Date(now.getTime() + retryHours * hour);
      expect(leftOut(first.state, ["acme/secret"], retry)).toEqual([]);
      const stillUnread = readerAlertPass(first.state, {
        tried: ["acme/secret"],
        unread: ["acme/secret"],
        now: retry,
      });
      expect(stillUnread.alerts).toEqual([]);
      const added = readerAlertPass(stillUnread.state, { tried: ["acme/secret"], unread: [], now });
      expect(added.state).toEqual(emptyReaderAlert);
    });
  });
});
