import { verifies } from "@halonicjs/testing-spec";
import { PLUGIN_RPC_ERROR_CODES } from "@paperclipai/plugin-sdk";
import { expect, test, vi } from "vitest";
import {
  paperclipReach,
  type ReachApi,
  unreachableCall,
  unreachableResponse,
} from "./paperclip-reach.ts";

const companyId = "company-1";
const at = (minutes: number) => new Date(Date.UTC(2026, 10, 25, 8, minutes));
const timeout = Object.assign(new Error('Worker→host call "issues.list" timed out after 30000ms'), {
  code: PLUGIN_RPC_ERROR_CODES.TIMEOUT,
});

/** A plugin context whose `issues.list` fails while `down` is true. */
function fakeContext(down: { value: boolean }) {
  const lines: string[] = [];
  const comments: { task: string; text: string }[] = [];
  const ctx = {
    config: { get: async () => ({ readerAlertTask: "task-16007" }) },
    issues: {
      list: async () => {
        if (down.value) {
          throw timeout;
        }
        return [];
      },
      createComment: vi.fn(async (task: string, text: string, _companyId?: string) => {
        comments.push({ task, text });
        return {};
      }),
    },
    logger: { info: (line: string) => lines.push(line), error: (line: string) => lines.push(line) },
  };
  return { ctx, lines, comments };
}

type FakeContext = ReturnType<typeof fakeContext>["ctx"];

/** The guard over the fake, which has only the calls these tests make. */
const reachOf = (ctx: FakeContext) => paperclipReach(ctx as FakeContext & ReachApi);

/** A pass that reads tasks, ignores a failed read, then decides with a comment. */
function decidingPass(reach: ReturnType<typeof reachOf>) {
  const context = reach.context as unknown as ReturnType<typeof fakeContext>["ctx"];
  return reach.guard("merge-control", async () => {
    await context.issues.list().catch(() => []);
    await context.issues.createComment("task-1", "decided", companyId);
  });
}

verifies("paperclip.paperclip-unreachable", () => {
  test("two unreachable passes decide nothing, and the first good one reports the gap once", async () => {
    const down = { value: true };
    const fake = fakeContext(down);
    const pass = decidingPass(reachOf(fake.ctx));
    await pass(companyId, at(4));
    await pass(companyId, at(8));
    const unreachable = fake.lines.filter((line) => line.includes("paperclip-unreachable"));
    expect(unreachable).toHaveLength(2);
    expect(unreachable[0]).toContain("timed out after 30000ms");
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

  test("Paperclip's own answers are not unreachable", async () => {
    expect(unreachableCall(new Error("Issue is not wakeable: done"))).toBeUndefined();
    expect(
      unreachableCall({ code: PLUGIN_RPC_ERROR_CODES.INVOCATION_SCOPE_DENIED, message: "denied" }),
    ).toBeUndefined();
    expect(
      await unreachableResponse(new Response('{"error":"forbidden"}', { status: 403 })),
    ).toBeUndefined();
    expect(await unreachableResponse(new Response("", { status: 404 }))).toBeUndefined();
    expect(await unreachableResponse(new Response("", { status: 502 }))).toEqual({
      reason: "HTTP 502",
      emptyForbidden: false,
    });
    const fake = fakeContext({ value: false });
    const reach = reachOf(fake.ctx);
    const refused = reach.guard("pr-watch", async () => {
      throw new Error("Issue is not wakeable: done");
    });
    await expect(refused(companyId, at(0))).rejects.toThrow("not wakeable");
    expect(fake.lines).toEqual([]);
  });

  test("a recovery comment that fails to post is posted by the next good pass", async () => {
    const down = { value: true };
    const fake = fakeContext(down);
    fake.ctx.issues.createComment.mockRejectedValueOnce(new Error("Paperclip unavailable"));
    const reach = reachOf(fake.ctx);
    const context = reach.context as unknown as typeof fake.ctx;
    const pass = reach.guard("pr-watch", async () => {
      await context.issues.list();
    });
    await pass(companyId, at(0));
    down.value = false;
    await pass(companyId, at(5));
    expect(fake.lines.join("\n")).toContain("couldn't post the Paperclip recovery");
    await pass(companyId, at(10));
    await pass(companyId, at(15));
    expect(fake.comments).toHaveLength(1);
    expect(fake.comments[0]?.text).toContain("1 skipped pass (pr-watch 1)");
  });
});
