import { verifies } from "@halonicjs/testing-spec";
import { PLUGIN_RPC_ERROR_CODES } from "@paperclipai/plugin-sdk";
import { expect, test, vi } from "vitest";
import { type JobApi, runWatcher } from "./job.ts";
import { paperclipReach, type ReachApi } from "./paperclip-reach.ts";
import {
  LoggedFailures,
  unreachableCall,
  unreachableFetch,
  unreachableResponse,
} from "./paperclip-unreachable.ts";
import { resolveSecretSetting } from "./secret-setting.ts";

const companyId = "company-1";
const at = (minutes: number) => new Date(Date.UTC(2026, 10, 25, 8, minutes));
const timeout = Object.assign(new Error('Worker→host call "issues.list" timed out after 30000ms'), {
  code: PLUGIN_RPC_ERROR_CODES.TIMEOUT,
});

/** A plugin context whose Paperclip reads fail while `down` is true. */
function fakeContext(down: { value: boolean }, alertTask = "task-16007") {
  const lines: string[] = [];
  const comments: { task: string; text: string }[] = [];
  const saved: unknown[] = [];
  const read = async () => {
    if (down.value) {
      throw timeout;
    }
    return [];
  };
  const ctx = {
    agents: { list: read },
    companies: { list: read },
    config: { get: async () => ({ readerAlertTask: alertTask }), read },
    entities: { list: read },
    issues: {
      list: read,
      relations: { get: read },
      createComment: vi.fn(async (task: string, text: string, _companyId?: string) => {
        comments.push({ task, text });
        return {};
      }),
    },
    projects: { list: read },
    secrets: { resolve: async () => ((await read()).length === 0 ? "token" : "") },
    state: {
      get: read,
      set: async (_key: unknown, value: unknown) => {
        saved.push(value);
      },
    },
    logger: { info: (line: string) => lines.push(line), error: (line: string) => lines.push(line) },
  };
  return { ctx, lines, comments, saved };
}

type FakeContext = ReturnType<typeof fakeContext>["ctx"];

/** The guard over the fake, which has only the calls these tests make. */
const reachOf = (ctx: FakeContext) => paperclipReach(ctx as FakeContext & ReachApi);

/** The fake as the guarded passes see it. */
const contextOf = (reach: ReturnType<typeof reachOf>) => reach.context as unknown as FakeContext;

/** A pass that reads tasks, ignores a failed read, then decides with a comment. */
function decidingPass(reach: ReturnType<typeof reachOf>, job = "merge-control") {
  const context = contextOf(reach);
  return reach.guard(job, async () => {
    await context.issues.list().catch(() => []);
    await context.issues.createComment("task-1", "decided", companyId);
  });
}

const unreachableLines = (lines: string[]) =>
  lines.filter((line) => line.includes("paperclip-unreachable"));

verifies("paperclip.paperclip-unreachable", () => {
  test("two unreachable passes decide nothing, and the first good one reports the gap once", async () => {
    const down = { value: true };
    const fake = fakeContext(down);
    const pass = decidingPass(reachOf(fake.ctx));
    await pass(companyId, at(4));
    await pass(companyId, at(8));
    const unreachable = unreachableLines(fake.lines);
    expect(unreachable).toHaveLength(2);
    expect(unreachable[0]).toContain("issues.list: TIMEOUT");
    expect(fake.comments).toEqual([]);
    down.value = false;
    await pass(companyId, at(12));
    await pass(companyId, at(16));
    const recovery = fake.comments.filter((comment) => comment.task === "task-16007");
    expect(recovery).toHaveLength(1);
    expect(recovery[0]?.text).toContain(
      "Paperclip unreachable from 25 Nov 09:04 CET to 25 Nov 09:12 CET",
    );
    expect(recovery[0]?.text).toContain("2 skipped passes (merge-control 2)");
    expect(fake.comments.filter((comment) => comment.text === "decided")).toHaveLength(2);
  });

  test("a gap ends only once every job that skipped in it works again", async () => {
    const fake = fakeContext({ value: false });
    const reach = reachOf(fake.ctx);
    // Only the watcher's API read fails, as with a wrong `apiUrl`; in-process calls still work.
    const fetch = reach.fetch(async () => new Response("", { status: 502 }));
    const failing = reach.guard("pr-watch", async () => {
      await fetch("https://paperclip.example/api/runs");
    });
    const working = reach.guard("pr-watch", async () => undefined);
    const mergeControl = reach.guard("merge-control", async () => undefined);
    await failing(companyId, at(0));
    await mergeControl(companyId, at(1));
    expect(fake.comments).toEqual([]);
    await failing(companyId, at(10));
    await mergeControl(companyId, at(11));
    await working(companyId, at(20));
    await mergeControl(companyId, at(21));
    expect(fake.comments).toHaveLength(1);
    expect(fake.comments[0]?.text).toContain("2 skipped passes (pr-watch 2)");
  });

  test("two passes that end a gap together post it once", async () => {
    const down = { value: true };
    const fake = fakeContext(down);
    const reach = reachOf(fake.ctx);
    await decidingPass(reach)(companyId, at(0));
    down.value = false;
    const good = reach.guard("merge-control", async () => undefined);
    await Promise.all([good(companyId, at(1)), good(companyId, at(1))]);
    expect(fake.comments).toHaveLength(1);
  });

  test("the state save still goes out after a step caught an unreachable call", async () => {
    const down = { value: true };
    const fake = fakeContext(down);
    const reach = reachOf(fake.ctx);
    const context = contextOf(reach);
    const pass = reach.guard("merge-control", async () => {
      await context.issues.createComment("task-1", "review task", companyId);
      await context.issues.list().catch(() => []);
      await expect(context.issues.createComment("task-1", "late", companyId)).rejects.toThrow(
        "Paperclip unreachable",
      );
      await context.state.set({ stateKey: "pass" }, { reviewerTasks: ["task-1"] });
    });
    await pass(companyId, at(0));
    expect(fake.saved).toEqual([{ reviewerTasks: ["task-1"] }]);
    expect(fake.comments.map((comment) => comment.text)).toEqual(["review task"]);
    expect(unreachableLines(fake.lines)[0]).toContain("apart from its state save");
  });

  test.each([
    "agents.list",
    "companies.list",
    "config.read",
    "entities.list",
    "issues.list",
    "issues.relations.get",
    "projects.list",
    "secrets.resolve",
    "state.get",
  ])("a timeout on %s counts the pass as unreachable", async (call) => {
    const fake = fakeContext({ value: true });
    const reach = reachOf(fake.ctx);
    const path = call.split(".");
    const method = path.pop() ?? "";
    const client = path.reduce<Record<string, unknown>>(
      (object, key) => object[key] as Record<string, unknown>,
      reach.context as unknown as Record<string, unknown>,
    );
    const pass = reach.guard("pr-watch", async () => {
      await (client[method] as () => Promise<unknown>)().catch(() => undefined);
      await fake.ctx.issues.createComment("task-1", "decided", companyId);
    });
    await pass(companyId, at(0));
    expect(unreachableLines(fake.lines)).toHaveLength(1);
  });

  test("a secret read that times out is an outage, not a missing setting", async () => {
    const fake = fakeContext({ value: true });
    const reach = reachOf(fake.ctx);
    const context = contextOf(reach);
    const pass = reach.guard("pr-watch", async () => {
      await resolveSecretSetting(context.secrets, "secret-ref", companyId, "githubToken");
    });
    await pass(companyId, at(0));
    expect(unreachableLines(fake.lines)).toHaveLength(1);
    expect(fake.lines.join("\n")).not.toContain("not configured");
  });

  test("an unreachable PR watcher pass ends without an error of its own", async () => {
    const down = { value: true };
    const fake = fakeContext(down);
    const githubToken = { type: "secret_ref", secretId: "secret-1" };
    Object.assign(fake.ctx.config, { get: async () => ({ githubToken }) });
    const reach = reachOf(fake.ctx);
    const context = reach.context as unknown as JobApi;
    const pass = reach.guard("pr-watch", (company, now) =>
      runWatcher(context, now, async () => [company]),
    );
    await pass(companyId, at(0));
    expect(unreachableLines(fake.lines)).toHaveLength(1);
    // With Paperclip back, the watcher's own count of failures still fails the job.
    down.value = false;
    await expect(pass(companyId, at(1))).rejects.toThrow(LoggedFailures);
  });

  test.each([
    [{ code: PLUGIN_RPC_ERROR_CODES.TIMEOUT, message: "timed out after 30000ms" }],
    [
      {
        code: PLUGIN_RPC_ERROR_CODES.WORKER_UNAVAILABLE,
        message: "Worker RPC host is shutting down",
      },
    ],
    [new Error("worker RPC host is not running")],
  ])("an in-process call that never reached the host is unreachable: %o", (error) => {
    expect(unreachableCall(error)?.emptyForbidden).toBe(false);
  });

  test("an in-process call's reason names the call and the code, never the message", () => {
    const timedOut = {
      code: PLUGIN_RPC_ERROR_CODES.TIMEOUT,
      message: "timed out sending secret-value-1",
    };
    const reason = unreachableCall(timedOut, "issues.get")?.reason;
    expect(reason).toBe("issues.get: TIMEOUT");
    expect(unreachableCall(new Error("worker RPC host is not running"), "state.get")?.reason).toBe(
      "state.get: worker RPC host not running",
    );
  });

  test("a network failure or a timeout names its code", () => {
    const refused = new TypeError("fetch failed", {
      cause: Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" }),
    });
    expect(unreachableFetch(refused)?.reason).toBe("fetch failed: ECONNREFUSED");
    const timeout = new DOMException("The operation was aborted due to timeout", "TimeoutError");
    expect(unreachableFetch(timeout)?.reason).toBe("fetch failed: TimeoutError");
  });

  test.each([
    ["a key with a line break", 'Headers.append: "Bearer secret-value-1\nx" is an invalid header'],
    ["a URL with a password", "URL that includes credentials: user secret-value-1"],
    ["no cause code", "fetch failed secret-value-1"],
  ])("a fetch refused before sending (%s) is not unreachable", (_case, message) => {
    expect(unreachableFetch(new TypeError(message))).toBeUndefined();
  });

  test("a fetch refused before sending is thrown, and no line or comment quotes the key", async () => {
    const fake = fakeContext({ value: false });
    const reach = reachOf(fake.ctx);
    const fetch = reach.fetch(async () => {
      throw new TypeError('Headers.append: "Bearer secret-value-1\nx" is an invalid header value.');
    });
    const failing = reach.guard("pr-watch", async () => {
      await fetch("https://paperclip.example/api/runs");
    });
    await expect(failing(companyId, at(0))).rejects.toThrow(TypeError);
    await reach.guard("pr-watch", async () => undefined)(companyId, at(5));
    expect(unreachableLines(fake.lines)).toHaveLength(0);
    expect(fake.comments).toHaveLength(0);
    expect(fake.lines.join("\n")).not.toContain("secret-value-1");
  });

  test("a network failure on the API fetch ends the pass", async () => {
    const fake = fakeContext({ value: false });
    const reach = reachOf(fake.ctx);
    const fetch = reach.fetch(async () => {
      throw new TypeError("fetch failed", { cause: { code: "ENOTFOUND" } });
    });
    await reach.guard("pr-watch", async () => {
      await fetch("https://paperclip.example/api/runs");
    })(companyId, at(0));
    expect(unreachableLines(fake.lines)[0]).toContain("fetch failed: ENOTFOUND");
  });

  test("an empty 403 from Paperclip's API names the Access audience mismatch", async () => {
    const fake = fakeContext({ value: false });
    const reach = reachOf(fake.ctx);
    const fetch = reach.fetch(async () => new Response("", { status: 403 }));
    const pass = reach.guard("pr-watch", async () => {
      await fetch("https://paperclip.example/api/runs");
    });
    await pass(companyId, at(0));
    await pass(companyId, at(5));
    expect(fake.lines[0]).toContain(
      "pr-watch: paperclip-unreachable (empty 403: likely a Cloudflare Access audience mismatch (path under the wrong Access app))",
    );
    const working = reach.guard("pr-watch", async () => undefined);
    await working(companyId, at(10));
    expect(fake.comments[0]?.text).toContain(
      "empty 403: likely a Cloudflare Access audience mismatch",
    );
  });

  test.each([502, 503, 504])(
    "an HTTP %i on the way to Paperclip is unreachable",
    async (status) => {
      expect(await unreachableResponse(new Response("", { status }))).toEqual({
        reason: `HTTP ${status}`,
        emptyForbidden: false,
      });
    },
  );

  test("Paperclip's own answers are not unreachable", async () => {
    expect(unreachableCall(new Error("Issue is not wakeable: done"))).toBeUndefined();
    expect(
      unreachableCall({ code: PLUGIN_RPC_ERROR_CODES.INVOCATION_SCOPE_DENIED, message: "denied" }),
    ).toBeUndefined();
    expect(
      await unreachableResponse(new Response('{"error":"forbidden"}', { status: 403 })),
    ).toBeUndefined();
    expect(await unreachableResponse(new Response("", { status: 404 }))).toBeUndefined();
    expect(await unreachableResponse(new Response("", { status: 501 }))).toBeUndefined();
    expect(await unreachableResponse(new Response("", { status: 505 }))).toBeUndefined();
    const fake = fakeContext({ value: false });
    const reach = reachOf(fake.ctx);
    const refused = reach.guard("pr-watch", async () => {
      throw new Error("Issue is not wakeable: done");
    });
    await expect(refused(companyId, at(0))).rejects.toThrow("not wakeable");
    expect(fake.lines).toEqual([]);
  });

  test("without a reader alert task, the recovery is logged instead", async () => {
    const down = { value: true };
    const fake = fakeContext(down, "");
    const pass = decidingPass(reachOf(fake.ctx));
    await pass(companyId, at(0));
    down.value = false;
    await pass(companyId, at(5));
    expect(fake.comments.filter((comment) => comment.text !== "decided")).toEqual([]);
    expect(fake.lines.join("\n")).toContain("1 skipped pass (merge-control 1)");
  });

  test("a recovery comment that fails to post is posted by the next good pass", async () => {
    const down = { value: true };
    const fake = fakeContext(down);
    fake.ctx.issues.createComment.mockRejectedValueOnce(new Error("refused for key pc-secret"));
    const reach = reachOf(fake.ctx);
    const context = contextOf(reach);
    const pass = reach.guard("pr-watch", async () => {
      await context.issues.list();
    });
    await pass(companyId, at(0));
    down.value = false;
    await pass(companyId, at(5));
    // Only the error's name or code, never its message.
    expect(fake.lines.join("\n")).toContain("couldn't post the Paperclip recovery: Error");
    expect(fake.lines.join("\n")).not.toContain("pc-secret");
    await pass(companyId, at(10));
    await pass(companyId, at(15));
    expect(fake.comments).toHaveLength(1);
    expect(fake.comments[0]?.text).toContain("1 skipped pass (pr-watch 1)");
  });

  test("a GitHub write after a caught unreachable call isn't sent", async () => {
    const fake = fakeContext({ value: true });
    const sent: string[] = [];
    const http = { fetch: async (url: string) => sent.push(url) };
    const reach = paperclipReach({ ...fake.ctx, http } as unknown as FakeContext & ReachApi);
    const context = reach.context as unknown as FakeContext & { http: typeof http };
    const pass = reach.guard("merge-control", async () => {
      await context.http.fetch("https://api.github.com/before");
      await context.issues.list().catch(() => []);
      await context.http.fetch("https://api.github.com/enqueue").catch(() => undefined);
    });
    await pass(companyId, at(0));
    expect(sent).toEqual(["https://api.github.com/before"]);
    expect(unreachableLines(fake.lines)).toHaveLength(1);
  });

  test("a GitHub failure alone is not Paperclip unreachable", async () => {
    const fake = fakeContext({ value: false });
    const http = { fetch: async () => Promise.reject(timeout) };
    const reach = paperclipReach({ ...fake.ctx, http } as unknown as FakeContext & ReachApi);
    const context = reach.context as unknown as FakeContext & { http: typeof http };
    const pass = reach.guard("merge-control", async () => {
      await context.http.fetch().catch(() => undefined);
    });
    await pass(companyId, at(0));
    expect(unreachableLines(fake.lines)).toEqual([]);
  });

  test("a bug in a pass that also lost Paperclip still fails the job", async () => {
    const fake = fakeContext({ value: true });
    const reach = reachOf(fake.ctx);
    const context = contextOf(reach);
    const bug = new TypeError("Cannot read properties of undefined");
    const pass = reach.guard("merge-control", async () => {
      await context.issues.list().catch(() => []);
      throw bug;
    });
    await expect(pass(companyId, at(0))).rejects.toBe(bug);
    expect(unreachableLines(fake.lines)).toHaveLength(1);
    // The outage's own error is the skipped pass, not a failure of the job.
    const outage = reach.guard("merge-control", async () => {
      await context.issues.list();
    });
    await expect(outage(companyId, at(1))).resolves.toBeUndefined();
  });
});
