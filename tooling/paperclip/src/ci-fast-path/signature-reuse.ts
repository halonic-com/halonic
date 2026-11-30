import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/**
 * The signature-only reuse step any repo can run (HAL-17911), halonic's
 * `infra/ci-runner/signature-reuse.mjs` (HAL-17896) with its constants as
 * settings. A repo's reuse job runs this file with `node` and reads its `run`
 * output: the id of the run whose results this run reuses, or nothing for a
 * full run. It imports only Node, so a repo can copy the one file.
 *
 * It answers a run only when the push is one commit on top of the previous
 * head that changes only the note, and only its signature lines; when the
 * previous head's newest completed run had a `ci-ok` job and every other job
 * passed or skipped, bar the ones that may fail; and when that run still has
 * the artifacts the repo names. Every doubt answers a full run, and the step
 * never fails. It isn't a trust boundary: a pull request runs its own copy,
 * and the merge queue still runs every job.
 */

const API = "https://api.github.com";
const MAX_PAGES = 5;
const TIMEOUT_MS = 10_000;
const SHA = /^[0-9a-f]{40}$/;

/** The notice a reuse writes; a later push reads `run=<id>` from it. */
export const REUSE_TITLE = "Signature-only push";

/** What the step decided, and why. */
export type Decision =
  | { readonly reuse: false; readonly why: string }
  | { readonly reuse: true; readonly run: string; readonly why: string };

/** The step's settings, from the workflow's env. */
export interface ReuseSettings {
  readonly token: string;
  readonly repo: string;
  readonly before: string;
  readonly after: string;
  readonly headRef: string;
  /** This run's id, so it never reuses itself. */
  readonly runId: string;
  /** The note's path, `{headRef}` filled in. */
  readonly note: string;
  /** Every added or removed line of the note, without its `+` or `-`, matches this. */
  readonly line: RegExp;
  /** The workflow's file name, such as `ci.yml`. */
  readonly workflowFile: string;
  /** The name of the job that shows a run ran in full. */
  readonly ciOk: string;
  /** The names of jobs that may have failed in the reused run (a missing signature fails them). */
  readonly mayFail: readonly string[];
  /** This job's name, so a reuse of a reuse finds the run that holds the results. */
  readonly reuseJob: string;
  /** Artifacts the reused run must still have. */
  readonly artifacts: readonly string[];
}

type GitHubGet = (path: string) => Promise<unknown>;
type Fields = Record<string, unknown>;
type Env = Readonly<Record<string, string | undefined>>;

const full = (why: string): Decision => ({ reuse: false, why });

const lines = (value: string | undefined) =>
  String(value ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/** A full run's reason when the push itself can't be a reuse, before any setting is read. */
function refusePush(env: Env): Decision | undefined {
  if (env["ATTEMPT"] !== "1") return full(`this is a re-run (attempt ${env["ATTEMPT"]})`);
  if (env["DRAFT"] === "true") return full("the pull request is a draft");
  const before = env["BEFORE"] ?? "";
  if (!SHA.test(before) || /^0+$/.test(before)) return full("the push has no previous head");
  if (!SHA.test(env["AFTER"] ?? "")) return full("the push has no new head");
  if (
    !/^[A-Za-z0-9._/-]+$/.test(env["HEAD_REF"] ?? "") ||
    !/^[\w.-]+\/[\w.-]+$/.test(env["REPO"] ?? "")
  ) {
    return full("the branch or the repository is missing");
  }
  if ((env["GH_TOKEN"] ?? "") === "") return full("there is no token to read the previous run");
  return undefined;
}

/** The settings, or a full run's reason when one is missing or the push can't be a reuse. */
export function readSettings(env: Env): ReuseSettings | Decision {
  const refused = refusePush(env);
  if (refused) return refused;
  const headRef = env["HEAD_REF"] ?? "";
  const named = ["REUSE_NOTE", "REUSE_LINE", "REUSE_WORKFLOW", "REUSE_CI_OK", "REUSE_JOB"];
  const unset = named.filter((name) => (env[name] ?? "") === "");
  if (unset.length > 0) return full(`${unset.join(", ")} isn't set`);
  let line: RegExp;
  try {
    line = new RegExp(env["REUSE_LINE"] ?? "");
  } catch {
    return full("REUSE_LINE isn't a regular expression");
  }
  return {
    token: env["GH_TOKEN"] ?? "",
    repo: env["REPO"] ?? "",
    before: env["BEFORE"] ?? "",
    after: env["AFTER"] ?? "",
    headRef,
    runId: env["RUN_ID"] ?? "",
    note: (env["REUSE_NOTE"] ?? "").replaceAll("{headRef}", headRef),
    line,
    workflowFile: env["REUSE_WORKFLOW"] ?? "",
    ciOk: env["REUSE_CI_OK"] ?? "",
    mayFail: lines(env["REUSE_MAY_FAIL"]),
    reuseJob: env["REUSE_JOB"] ?? "",
    artifacts: lines(env["REUSE_ARTIFACTS"]),
  };
}

const list = (value: unknown): readonly Fields[] =>
  Array.isArray(value) ? (value as Fields[]) : [];

/** Whether `compare` (GitHub's compare of `before...after`) is one commit that only signs the note. */
export function checkPush(compare: Fields, settings: ReuseSettings): Decision | undefined {
  const { before, after, note, line } = settings;
  if (compare["status"] !== "ahead" || compare["ahead_by"] !== 1 || compare["behind_by"] !== 0) {
    return full(`${after.slice(0, 7)} isn't one commit on top of ${before.slice(0, 7)}`);
  }
  const commit = list(compare["commits"])[0];
  const parents = list(commit?.["parents"]).map((parent) => parent["sha"]);
  if (commit?.["sha"] !== after || parents.length !== 1 || parents[0] !== before) {
    return full(`the new head's only parent isn't ${before.slice(0, 7)} (a rebase or a merge)`);
  }
  const files = list(compare["files"]);
  const file = files[0];
  if (files.length !== 1 || file?.["filename"] !== note || file["status"] !== "modified") {
    const names = files.map((each) => each["filename"]).join(", ");
    return full(`the push changes ${names || "no file"}, not only ${note}`);
  }
  const patch = file["patch"];
  if (typeof patch !== "string") return full(`GitHub gave no diff of ${note}`);
  const changed = patch.split("\n").filter((text) => /^[+-]/.test(text));
  if (changed.length === 0 || changed.some((text) => !line.test(text.slice(1)))) {
    return full(`${note} changes more than its signature lines`);
  }
  return undefined;
}

/** Whether a run's latest attempt ran in full and every job passed, bar the ones that may fail. */
export function checkJobs(jobs: readonly Fields[], settings: ReuseSettings): string | undefined {
  if (!jobs.some((job) => job["name"] === settings.ciOk)) {
    return `it has no ${settings.ciOk} job (a light or empty run)`;
  }
  const mayFail = [settings.ciOk, ...settings.mayFail];
  const bad = jobs.filter(
    (job) =>
      !mayFail.includes(String(job["name"])) &&
      job["conclusion"] !== "success" &&
      job["conclusion"] !== "skipped",
  );
  if (bad.length === 0) return undefined;
  return `its job ${bad.map((job) => `${job["name"]} (${job["conclusion"]})`).join(", ")} didn't pass`;
}

/** Every page of a list endpoint, read as `key`, up to MAX_PAGES pages of 100. */
async function getAll(api: GitHubGet, path: string, key: string): Promise<readonly Fields[]> {
  const items: Fields[] = [];
  const join = path.includes("?") ? "&" : "?";
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const answer = (await api(`${path}${join}per_page=100&page=${page}`)) as Fields | null;
    const found = answer?.[key];
    if (!Array.isArray(found)) throw new Error(`no ${key} list in the answer for ${path}`);
    items.push(...found);
    if (found.length < 100) return items;
  }
  throw new Error(`more than ${MAX_PAGES} pages for ${path}`);
}

/** The newest completed run of `before` on this branch, other than this one. */
async function previousRun(api: GitHubGet, settings: ReuseSettings): Promise<Fields | undefined> {
  const { repo, workflowFile, before, headRef, runId } = settings;
  const path = `/repos/${repo}/actions/workflows/${encodeURIComponent(workflowFile)}/runs?event=pull_request&head_sha=${before}`;
  const runs = (await getAll(api, path, "workflow_runs")).filter(
    (run) =>
      run["head_sha"] === before &&
      run["head_branch"] === headRef &&
      run["status"] === "completed" &&
      String(run["id"]) !== runId,
  );
  return [...runs].sort((a, b) =>
    String(b["created_at"]).localeCompare(String(a["created_at"])),
  )[0];
}

const jobsOf = (api: GitHubGet, settings: ReuseSettings, runId: string) =>
  getAll(api, `/repos/${settings.repo}/actions/runs/${runId}/jobs?filter=latest`, "jobs");

/** The run an earlier reuse named in its notice, when `jobs` holds a reuse that succeeded. */
async function reusedBy(
  api: GitHubGet,
  jobs: readonly Fields[],
  settings: ReuseSettings,
): Promise<string | undefined> {
  const job = jobs.find(
    (each) => each["name"] === settings.reuseJob && each["conclusion"] === "success",
  );
  const url = job?.["check_run_url"];
  if (typeof url !== "string") return undefined;
  const notes = await api(`${url}/annotations?per_page=100`);
  if (!Array.isArray(notes)) throw new Error(`no annotations for ${settings.reuseJob}`);
  for (const note of notes as Fields[]) {
    const match = /\brun=([0-9]+)\b/.exec(String(note["message"] ?? ""));
    if (note["title"] === REUSE_TITLE && match?.[1]) return match[1];
  }
  return undefined;
}

/** Asks GitHub and decides; any error becomes a full run in `main`. */
export async function decide(settings: ReuseSettings, api: GitHubGet): Promise<Decision> {
  const { repo, before, after } = settings;
  const compare = (await api(`/repos/${repo}/compare/${before}...${after}`)) as Fields;
  const push = checkPush(compare ?? {}, settings);
  if (push) return push;
  const previous = await previousRun(api, settings);
  if (!previous) return full(`${before.slice(0, 7)} has no completed run`);
  let source = String(previous["id"]);
  const jobs = await jobsOf(api, settings, source);
  const bad = checkJobs(jobs, settings);
  if (bad) return full(`run ${source} can't be reused: ${bad}`);
  // A previous run that reused another one points at the run that has the results.
  const earlier = await reusedBy(api, jobs, settings);
  if (earlier) {
    source = earlier;
    const sourceBad = checkJobs(await jobsOf(api, settings, source), settings);
    if (sourceBad) return full(`run ${source} can't be reused: ${sourceBad}`);
  }
  const artifacts = await getAll(
    api,
    `/repos/${repo}/actions/runs/${source}/artifacts`,
    "artifacts",
  );
  const gone = settings.artifacts.filter(
    (name) => !artifacts.some((each) => each["name"] === name && each["expired"] === false),
  );
  if (gone.length > 0) return full(`run ${source}'s artifacts ${gone.join(", ")} are gone`);
  const why = `only ${settings.note}'s signature lines changed since ${before.slice(0, 7)}`;
  return { reuse: true, run: source, why };
}

/** A GET on GitHub's REST API with the token, its JSON, or an error for any status but 200. */
function gitHub(token: string, fetchImpl: typeof fetch): GitHubGet {
  return async (path) => {
    const url = path.startsWith(`${API}/`) ? path : `${API}${path}`;
    const response = await fetchImpl(url, {
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${token}`,
        "x-github-api-version": "2022-11-28",
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status !== 200) throw new Error(`GitHub answered ${response.status} for ${path}`);
    return response.json();
  };
}

/** The job's step: decides, writes the `run` output and a notice, and never fails. */
export async function main(
  env: Env = process.env,
  fetchImpl = globalThis.fetch,
): Promise<Decision> {
  const settings = readSettings(env);
  let result: Decision;
  if ("reuse" in settings) {
    result = settings;
  } else {
    try {
      result = await decide(settings, gitHub(settings.token, fetchImpl));
    } catch (error) {
      result = full(`the check failed: ${(error as Error).message}`);
    }
  }
  if (!result.reuse) {
    console.log(`::notice title=Full run::${result.why}, so every job runs.`);
    return result;
  }
  console.log(
    `::notice title=${REUSE_TITLE}::${result.why}, so this run reuses the results of run=${result.run}.`,
  );
  const output = env["GITHUB_OUTPUT"];
  if (output) appendFileSync(output, `run=${result.run}\n`);
  return result;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
