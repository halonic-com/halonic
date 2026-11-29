import { verifies } from "@halonicjs/testing-spec";
import { expect, test } from "vitest";
import { boundedCache } from "./facts-cache.ts";
import { groupJobLabelsOf } from "./facts-group-jobs.ts";
import type { RestRun } from "./facts-runs.ts";
import { entry } from "./merge-control.test-helper.ts";

const repo = "acme/widgets";

function run(id: number, headSha: string, status: string): RestRun {
  return {
    id,
    name: id % 2 === 0 ? "CI" : "Built-on label",
    event: "merge_group",
    head_sha: headSha,
    head_branch: `gh-readonly-queue/main/pr-1-${headSha}`,
    status,
    conclusion: status === "completed" ? "success" : null,
    created_at: "2026-11-24T21:50:00Z",
    updated_at: "2026-11-24T21:50:00Z",
    html_url: `https://github.com/${repo}/actions/runs/${id}`,
  };
}

/** A GET that answers each run's jobs and counts the calls. */
function jobsGet(jobs: Record<number, { status: string; labels: string[] }[]>) {
  const calls: string[] = [];
  const get = async (path: string): Promise<unknown> => {
    calls.push(path);
    const id = Number(/runs\/(\d+)\/jobs/.exec(path)?.[1]);
    return { jobs: jobs[id] ?? [] };
  };
  return { get, calls };
}

verifies("paperclip.merge-control-release-batches", () => {
  test("a group's labels are those of its started jobs, from every run of its commit", async () => {
    const { get } = jobsGet({
      11: [{ status: "completed", labels: ["ubuntu-latest"] }],
      12: [
        { status: "in_progress", labels: ["ubuntu-latest"] },
        { status: "queued", labels: ["large"] },
      ],
    });
    const queue = [entry(1, 1), entry(2, 2, { groupHead: null })];
    const runs = [run(11, "group-1", "completed"), run(12, "group-1", "in_progress")];
    const labels = await groupJobLabelsOf(get, repo, queue, runs, boundedCache());
    expect(labels).toEqual({ "group-1": ["ubuntu-latest"] });
  });

  test("a group with no started job is left out", async () => {
    const { get } = jobsGet({ 12: [{ status: "queued", labels: ["large"] }] });
    const labels = await groupJobLabelsOf(
      get,
      repo,
      [entry(1, 1)],
      [run(12, "group-1", "queued")],
      boundedCache(),
    );
    expect(labels).toEqual({});
  });

  test("a finished run's jobs are read once; an unfinished one's every pass", async () => {
    const { get, calls } = jobsGet({
      11: [{ status: "completed", labels: ["ubuntu-latest"] }],
      12: [{ status: "in_progress", labels: ["large"] }],
    });
    const cache = boundedCache<string[]>();
    const runs = [run(11, "group-1", "completed"), run(12, "group-1", "in_progress")];
    await groupJobLabelsOf(get, repo, [entry(1, 1)], runs, cache);
    const labels = await groupJobLabelsOf(get, repo, [entry(1, 1)], runs, cache);
    expect(labels).toEqual({ "group-1": ["ubuntu-latest", "large"] });
    expect(calls.filter((path) => path.includes("/runs/11/"))).toHaveLength(1);
    expect(calls.filter((path) => path.includes("/runs/12/"))).toHaveLength(2);
  });
});
