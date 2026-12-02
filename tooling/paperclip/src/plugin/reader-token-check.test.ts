import { verifies } from "@halonicjs/testing-spec";
import { expect, test } from "vitest";
import type { Fetch } from "../pr-watcher/github.ts";
import { fakeHost, fakeJobContext, fakeState } from "./fake-host.test-helper.ts";
import { runWatcher } from "./job.ts";
import { checkedReaderToken, type ReaderTokenApi } from "./reader-token-check.ts";

/** The reader token's check (HAL-18132 item 8). */

const start = new Date("2026-12-02T05:00:00Z");
const minutes = (count: number) => new Date(start.getTime() + count * 60_000);
const alertTask = "HAL-16007";
const projectRepos = ["halonic-com/halonic", "halonic-com/cloud", "halonic-com/website"];

type Repository = { full_name: string; permissions?: Record<string, boolean> };

const readOnly = (name: string): Repository => ({
  full_name: name,
  permissions: { admin: false, push: false, pull: true },
});

/** GitHub answering each token from `byToken`: a repository list, or a status. */
function gitHub(byToken: Record<string, readonly Repository[] | number | Error>) {
  const asked: string[] = [];
  const fetch: Fetch = async (url, init) => {
    const token = (init.headers["authorization"] ?? "").replace("Bearer ", "");
    asked.push(url);
    const answer = byToken[token] ?? 401;
    if (answer instanceof Error) {
      throw answer;
    }
    if (typeof answer === "number") {
      return new Response(JSON.stringify({ message: `bad ${token}` }), { status: answer });
    }
    return new Response(JSON.stringify({ total_count: answer.length, repositories: answer }), {
      status: 200,
    });
  };
  return { fetch, asked };
}

/** A plugin context whose `githubToken` setting reads `tokens` in turn, the last one after that. */
function setUp(
  tokens: readonly string[],
  options: { failPost?: boolean | ((body: string) => boolean); projectsDown?: boolean } = {},
) {
  const comments: string[] = [];
  const logs: string[] = [];
  let reads = 0;
  const { state } = fakeState();
  const ctx: ReaderTokenApi = {
    state,
    secrets: {
      resolve: async () => tokens[Math.min(reads++, tokens.length - 1)] ?? "",
    },
    issues: {
      createComment: async (_task: string, body: string) => {
        const fail = options.failPost;
        if (fail === true || (typeof fail === "function" && fail(body))) {
          throw new Error("host down");
        }
        comments.push(body);
        return {} as Awaited<ReturnType<ReaderTokenApi["issues"]["createComment"]>>;
      },
    },
    logger: {
      info: (message: string) => logs.push(message),
      error: (message: string) => logs.push(message),
    },
    projects: {
      list: async () => {
        if (options.projectsDown === true) {
          throw new Error("projects down");
        }
        return [{ id: "website" }] as never;
      },
      listWorkspaces: async () => [{ repoUrl: "https://github.com/halonic-com/website" }] as never,
    },
  };
  return { ctx, comments, logs };
}

function check(ctx: ReaderTokenApi, fetch: Fetch, now: Date, dryRun = false) {
  return checkedReaderToken(ctx, {
    companyId: "acme",
    ref: { type: "secret_ref", secretId: "reader" },
    configured: ["halonic-com/halonic", "halonic-com/cloud"],
    alertTask,
    dryRun,
    fetch,
    now,
  });
}

verifies("paperclip.reader-token-check", () => {
  test("(i) a token whose list lacks one project repo gives one alert naming that repo", async () => {
    const { ctx, comments } = setUp(["tok-a"]);
    const { fetch } = gitHub({
      "tok-a": [readOnly("halonic-com/halonic"), readOnly("halonic-com/cloud")],
    });

    expect(await check(ctx, fetch, start)).toBe("tok-a");
    expect(await check(ctx, fetch, minutes(61))).toBe("tok-a");

    expect(comments).toHaveLength(1);
    expect(comments[0]).toContain("halonic-com/website");
  });

  test("a token that reaches every project repo, read-only, alerts nothing", async () => {
    const { ctx, comments } = setUp(["tok-a"]);
    const { fetch } = gitHub({ "tok-a": projectRepos.map(readOnly) });

    expect(await check(ctx, fetch, start)).toBe("tok-a");
    expect(comments).toEqual([]);
  });

  test("GitHub is asked at the first pass and then at most once an hour", async () => {
    const { ctx } = setUp(["tok-a"]);
    const { fetch, asked } = gitHub({ "tok-a": projectRepos.map(readOnly) });

    await check(ctx, fetch, start);
    await check(ctx, fetch, minutes(10));
    await check(ctx, fetch, minutes(59));
    expect(asked).toHaveLength(1);
    await check(ctx, fetch, minutes(60));
    expect(asked).toHaveLength(2);
    expect(asked[0]).toBe("https://api.github.com/installation/repositories?per_page=100&page=1");
  });

  test("(k) a token with a write permission gives one alert and isn't used for reads", async () => {
    const { ctx, comments } = setUp(["tok-w"]);
    const writable = { full_name: "halonic-com/halonic", permissions: { push: true, pull: true } };
    const { fetch } = gitHub({
      "tok-w": [writable, readOnly("halonic-com/cloud"), readOnly("halonic-com/website")],
    });

    expect(await check(ctx, fetch, start)).toBeUndefined();
    expect(await check(ctx, fetch, minutes(10))).toBeUndefined();

    expect(comments).toHaveLength(1);
    expect(comments[0]).toContain("`push` on halonic-com/halonic");
  });

  test("(k) the watcher sends no read with a token that may write", async () => {
    const { host } = fakeHost([]);
    const job = fakeJobContext({
      host,
      configs: { acme: { githubToken: { type: "secret_ref", secretId: "reader" } } },
      answers: {
        "/installation/repositories?per_page=100&page=1": {
          total_count: 1,
          repositories: [{ full_name: "halonic-com/halonic", permissions: { push: true } }],
        },
      },
    });

    await runWatcher(job.ctx, start);

    expect(job.sent.map((request) => new URL(request.url).pathname)).toEqual([
      "/installation/repositories",
    ]);
    expect(job.logs.map((log) => log.message)).toContainEqual(
      expect.stringContaining("not read-only; it runs no pass with it"),
    );
  });

  test("(l) a 401 that persists after the re-read gives the mint-failed alert once", async () => {
    const { ctx, comments } = setUp(["tok-old"]);
    const { fetch, asked } = gitHub({});

    expect(await check(ctx, fetch, start)).toBeUndefined();
    expect(await check(ctx, fetch, minutes(61))).toBeUndefined();

    expect(asked).toHaveLength(2);
    expect(comments).toEqual([
      expect.stringContaining(
        "reader token invalid: mint failed or old key deleted before the new token was minted",
      ),
    ]);
  });

  test("a 401 on a token the host has just replaced checks the new one and uses it", async () => {
    const { ctx, comments } = setUp(["tok-old", "tok-new"]);
    const { fetch, asked } = gitHub({ "tok-new": projectRepos.map(readOnly) });

    expect(await check(ctx, fetch, start)).toBe("tok-new");
    expect(asked).toHaveLength(2);
    expect(comments).toEqual([]);
  });

  test("a setting unchanged for over 70 minutes alerts 'not rotated' once; a new token clears it", async () => {
    const tokens = ["tok-a"];
    const { ctx, comments } = setUp(tokens);
    const { fetch } = gitHub({
      "tok-a": projectRepos.map(readOnly),
      "tok-b": projectRepos.map(readOnly),
    });

    await check(ctx, fetch, start);
    await check(ctx, fetch, minutes(70));
    expect(comments).toEqual([]);
    await check(ctx, fetch, minutes(71));
    await check(ctx, fetch, minutes(80));
    expect(comments).toEqual([expect.stringContaining("reader token not rotated")]);
    expect(comments[0]).toContain("2 Dec 06:00 CET");

    tokens[0] = "tok-b";
    await check(ctx, fetch, minutes(90));
    await check(ctx, fetch, minutes(100));
    expect(comments).toHaveLength(1);
  });

  test("no answer from GitHub alerts nothing, uses the token and asks again at the next pass", async () => {
    const { ctx, comments, logs } = setUp(["tok-a"]);
    const { fetch, asked } = gitHub({ "tok-a": 502 });

    expect(await check(ctx, fetch, start)).toBe("tok-a");
    expect(await check(ctx, fetch, minutes(10))).toBe("tok-a");

    expect(asked).toHaveLength(2);
    expect(comments).toEqual([]);
    expect(logs).toContain("PR watcher: couldn't check the reader token: GitHub answered 502");
  });

  test("a failed post alerts again at the next check", async () => {
    const post = { failPost: true };
    const { ctx, comments, logs } = setUp(["tok-old"], post);
    const { fetch } = gitHub({});
    await check(ctx, fetch, start);
    expect(comments).toEqual([]);
    expect(logs).toContain("PR watcher: couldn't post the reader token alert: Error");

    post.failPost = false;
    await check(ctx, fetch, minutes(10));
    expect(comments).toEqual([expect.stringContaining("reader token invalid")]);
  });

  test("a dry run logs the alert instead of posting it", async () => {
    const { ctx, comments, logs } = setUp(["tok-old"]);
    await check(ctx, gitHub({}).fetch, start, true);
    expect(comments).toEqual([]);
    expect(logs).toContainEqual(
      expect.stringContaining("Reader alert (dry run): PR watcher: reader token invalid"),
    );
  });

  test("(m) no token value appears in any alert or log", async () => {
    const secret = "ghs_SECRETVALUE";
    const failure = new TypeError(`fetch failed for ${secret}`, {
      cause: { code: "ECONNRESET", message: secret },
    });
    const outputs: string[] = [];
    for (const answer of [
      401,
      502,
      failure,
      [{ full_name: "halonic-com/halonic", permissions: { push: true } }],
    ]) {
      const { ctx, comments, logs } = setUp([secret]);
      await check(ctx, gitHub({ [secret]: answer as never }).fetch, start);
      await check(ctx, gitHub({ [secret]: answer as never }).fetch, minutes(75));
      outputs.push(...comments, ...logs);
    }

    expect(outputs.length).toBeGreaterThan(4);
    expect(outputs).toContainEqual(expect.stringContaining("ECONNRESET"));
    expect(outputs.filter((line) => line.includes(secret))).toEqual([]);
  });

  test("(m) a setting with a line break is never sent and the watcher logs no token", async () => {
    const secret = "ghs_FAKEKEYONE\nghs_FAKEKEYTWO";
    const { host } = fakeHost([]);
    const job = fakeJobContext({
      host,
      configs: { acme: { githubToken: { type: "secret_ref", secretId: "reader" } } },
      answers: {},
      secret: async () => secret,
    });

    await runWatcher(job.ctx, start);

    expect(job.sent).toEqual([]);
    const messages = job.logs.map((log) => `${log.message} ${JSON.stringify(log.meta)}`);
    expect(messages).toContainEqual(expect.stringContaining("the reader token is malformed"));
    expect(messages.filter((line) => line.includes("FAKEKEY"))).toEqual([]);
  });

  test("a malformed setting alerts once and sends nothing; a well-formed one is used at once", async () => {
    const tokens = ["tok-a\rtok-b"];
    const { ctx, comments } = setUp(tokens);
    const { fetch, asked } = gitHub({ "tok-c": projectRepos.map(readOnly) });

    expect(await check(ctx, fetch, start)).toBeUndefined();
    expect(await check(ctx, fetch, minutes(5))).toBeUndefined();
    expect(asked).toEqual([]);
    expect(comments).toEqual([expect.stringContaining("reader token malformed")]);
    expect(comments[0]).not.toContain("tok-");

    tokens[0] = "tok-c";
    expect(await check(ctx, fetch, minutes(10))).toBe("tok-c");
    expect(asked).toHaveLength(1);
  });

  test("a well-formed token after a malformed setting whose first check gets no answer isn't called malformed", async () => {
    const tokens = ["tok-a\rtok-b"];
    const { ctx, logs } = setUp(tokens);
    const answers: Record<string, readonly Repository[] | number | Error> = {
      "tok-c": new TypeError("fetch failed", { cause: { code: "ECONNRESET" } }),
    };
    const { fetch } = gitHub(answers);

    expect(await check(ctx, fetch, start)).toBeUndefined();
    tokens[0] = "tok-c";
    expect(await check(ctx, fetch, minutes(10))).toBeUndefined();
    expect(logs.at(-1)).toContain("the reader token isn't checked yet");
    answers["tok-c"] = projectRepos.map(readOnly);
    expect(await check(ctx, fetch, minutes(20))).toBe("tok-c");
  });

  test("a token with a trailing line break is trimmed and used", async () => {
    const { ctx, comments } = setUp(["tok-a\n"]);
    const { fetch } = gitHub({ "tok-a": projectRepos.map(readOnly) });

    expect(await check(ctx, fetch, start)).toBe("tok-a");
    expect(comments).toEqual([]);
  });

  for (const refused of [401, "push"] as const) {
    test(`a new token after a ${refused} finding is checked and used at once, not after an hour`, async () => {
      const tokens = ["tok-old"];
      const { ctx } = setUp(tokens);
      const writable = { full_name: "halonic-com/halonic", permissions: { push: true } };
      const { fetch, asked } = gitHub({
        "tok-old": refused === 401 ? 401 : [writable],
        "tok-new": projectRepos.map(readOnly),
      });

      expect(await check(ctx, fetch, start)).toBeUndefined();
      expect(await check(ctx, fetch, minutes(5))).toBeUndefined();
      const before = asked.length;
      tokens[0] = "tok-new";
      expect(await check(ctx, fetch, minutes(10))).toBe("tok-new");
      expect(asked).toHaveLength(before + 1);
    });

    test(`a new token after a ${refused} finding whose first check gets no answer is asked about again at the next pass`, async () => {
      const tokens = ["tok-old"];
      const { ctx, logs } = setUp(tokens);
      const writable = { full_name: "halonic-com/halonic", permissions: { push: true } };
      const answers: Record<string, readonly Repository[] | number | Error> = {
        "tok-old": refused === 401 ? 401 : [writable],
        "tok-new": new TypeError("fetch failed", { cause: { code: "ECONNRESET" } }),
      };
      const { fetch, asked } = gitHub(answers);

      expect(await check(ctx, fetch, start)).toBeUndefined();
      tokens[0] = "tok-new";
      const before = asked.length;
      expect(await check(ctx, fetch, minutes(10))).toBeUndefined();
      expect(logs.at(-1)).toContain("isn't checked yet");
      answers["tok-new"] = projectRepos.map(readOnly);
      expect(await check(ctx, fetch, minutes(20))).toBe("tok-new");
      expect(asked).toHaveLength(before + 2);
    });
  }

  test("a list without permissions alerts once that the write check didn't run, and uses the token", async () => {
    const { ctx, comments } = setUp(["tok-a"]);
    const { fetch } = gitHub({ "tok-a": projectRepos.map((name) => ({ full_name: name })) });

    expect(await check(ctx, fetch, start)).toBe("tok-a");
    expect(await check(ctx, fetch, minutes(61))).toBe("tok-a");
    expect(comments).toEqual([expect.stringContaining("write permissions weren't checked")]);
  });

  test("a partly failed post posts only the rest at the next pass", async () => {
    const post = { failPost: (body: string) => body.includes("`push`") };
    const { ctx, comments } = setUp(["tok-w"], post);
    const writable = { full_name: "halonic-com/halonic", permissions: { push: true } };
    const { fetch } = gitHub({ "tok-w": [writable, readOnly("halonic-com/cloud")] });

    await check(ctx, fetch, start);
    expect(comments).toEqual([expect.stringContaining("halonic-com/website")]);

    post.failPost = () => false;
    await check(ctx, fetch, minutes(10));
    expect(comments).toHaveLength(2);
    expect(comments[1]).toContain("`push`");
  });

  test("a failed project list counts as no answer: the last findings stand and alert no more", async () => {
    const options = { projectsDown: false };
    const { ctx, comments } = setUp(["tok-a"], options);
    const { fetch, asked } = gitHub({
      "tok-a": [readOnly("halonic-com/halonic"), readOnly("halonic-com/cloud")],
    });

    await check(ctx, fetch, start);
    options.projectsDown = true;
    await check(ctx, fetch, minutes(61));
    await check(ctx, fetch, minutes(62));
    options.projectsDown = false;
    await check(ctx, fetch, minutes(63));

    expect(asked).toHaveLength(4);
    expect(comments).toEqual([expect.stringContaining("halonic-com/website")]);
  });
});
