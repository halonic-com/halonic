import { verifies } from "@halonicjs/testing-spec";
import { expect, test, vi } from "vitest";
import { now } from "../merge-control/merge-control.test-helper.ts";
import { type MergeControlApi, mergeControlPass } from "./merge-control-job.ts";
import { passLock } from "./merge-control-lock.ts";
import { readerTokenRef } from "./required-settings.test-helper.ts";
import {
  emptySettingWarning,
  type RequiredSettingsCheck,
  refuseOnEmpty,
} from "./required-settings.ts";

const companyId = "company-1";

/** A host whose settings the test changes between passes. */
function fakeHost(config: Record<string, unknown>, failPosts = 0) {
  const stored = new Map<string, unknown>();
  const lines: string[] = [];
  let failing = failPosts;
  const createComment = vi.fn(async () => {
    if (failing > 0) {
      failing -= 1;
      throw new Error("Paperclip refused the comment");
    }
    return {};
  });
  const settings = { current: config };
  const ctx = {
    config: { get: async () => settings.current },
    secrets: { resolve: vi.fn(async () => "ghs_reader_token_for_tests") },
    http: { fetch: vi.fn() },
    issues: { createComment, listComments: async () => [] },
    logger: { info: (line: string) => lines.push(line), error: (line: string) => lines.push(line) },
  } as unknown as MergeControlApi;
  const state = {
    get: async (key: { namespace: string; stateKey: string }) =>
      stored.get(`${key.namespace}/${key.stateKey}`) ?? null,
    set: async (key: { namespace: string; stateKey: string }, value: unknown) => {
      stored.set(`${key.namespace}/${key.stateKey}`, value);
    },
  };
  const lock = passLock(state as never);
  const read = vi.fn(async () => {
    throw new Error("a refused pass reads no facts");
  });
  const pass = () => mergeControlPass(ctx, lock, companyId, now, read);
  return { ctx, settings, stored, lines, createComment, read, pass };
}

const shadow = (extra: Record<string, unknown> = {}) => ({
  githubToken: readerTokenRef,
  readerAlertTask: "task-16007",
  mergeControl: { mode: "shadow", ...extra },
});

verifies("paperclip.required-settings", () => {
  test("(c2) a saved empty repos and no mergerLogin name both and read no facts", async () => {
    const host = fakeHost({ ...shadow(), repos: [] });
    const result = await host.pass();
    expect(result).toEqual({
      degraded: true,
      summary: "Merge control: not configured: repos, mergerLogin",
    });
    expect(host.read).not.toHaveBeenCalled();
    expect(host.ctx.http.fetch).not.toHaveBeenCalled();
  });

  test("(c3) an empty mergerLogin in shadow mode warns once and saves no pass state", async () => {
    const host = fakeHost(shadow());
    await host.pass();
    await host.pass();
    expect(host.createComment).toHaveBeenCalledTimes(1);
    expect(host.createComment).toHaveBeenCalledWith(
      "task-16007",
      emptySettingWarning("Merge control", "mergerLogin"),
      companyId,
    );
    expect([...host.stored.keys()]).toEqual(["required-settings/merge-control"]);
    expect(host.lines.filter((line) => line.includes("not configured"))).toHaveLength(1);
  });

  test("a setting filled and then emptied again warns again", async () => {
    const host = fakeHost(shadow());
    await host.pass();
    host.settings.current = shadow({ mergerLogin: "acme-queue", diffTask: "" });
    host.read.mockResolvedValueOnce({ snapshot: undefined, observed: [] } as never);
    // The filled pass goes on to read; its own outcome doesn't matter here.
    await host.pass().catch(() => undefined);
    expect(host.read).toHaveBeenCalledTimes(1);
    host.settings.current = shadow();
    await host.pass();
    expect(host.createComment).toHaveBeenCalledTimes(2);
  });

  test("a failed warning is posted at the next pass, and only once", async () => {
    const host = fakeHost(shadow(), 1);
    await host.pass();
    await host.pass();
    await host.pass();
    expect(host.createComment).toHaveBeenCalledTimes(2);
  });

  test("an unbound githubToken is empty, and the host's error appears nowhere", async () => {
    const host = fakeHost(shadow({ mergerLogin: "acme-queue" }));
    vi.mocked(host.ctx.secrets.resolve).mockRejectedValue(
      new Error("Secret is not bound to plugin (ghs_must_never_show)"),
    );
    const result = await host.pass();
    expect(result?.summary).toBe("Merge control: not configured: githubToken");
    const everything = JSON.stringify([...host.lines, ...host.stored.values(), result]);
    expect(everything).not.toContain("ghs_must_never_show");
    expect(JSON.stringify(host.createComment.mock.calls)).not.toContain("ghs_must_never_show");
  });

  test("act mode also requires the queue token", async () => {
    const host = fakeHost({
      ...shadow({ mergerLogin: "acme-queue" }),
      mergeControl: { mode: "act", mergerLogin: "acme-queue" },
    });
    const result = await host.pass();
    expect(result?.summary).toBe("Merge control: not configured: mergeQueueToken");
    expect(host.read).not.toHaveBeenCalled();
  });

  test("a dry run, or no alert task, logs the warning instead of posting it", async () => {
    const lines: string[] = [];
    const createComment = vi.fn();
    const stored = new Map<string, unknown>();
    const ctx = {
      state: {
        get: async () => stored.get("warned") ?? null,
        set: async (_key: unknown, value: unknown) => {
          stored.set("warned", value);
        },
      },
      issues: { createComment },
      logger: {
        info: (line: string) => lines.push(line),
        error: (line: string) => lines.push(line),
      },
    };
    const check: RequiredSettingsCheck = {
      companyId,
      job: "PR watcher",
      required: ["repos", "githubToken"],
      empty: ["githubToken"],
      alertTask: "",
      dryRun: false,
    };
    expect(await refuseOnEmpty(ctx, check)).toBe("not configured: githubToken");
    expect(createComment).not.toHaveBeenCalled();
    expect(lines[0]).toBe(
      `Required setting warning (no task set): ${emptySettingWarning("PR watcher", "githubToken")}`,
    );
    expect(await refuseOnEmpty(ctx, { ...check, empty: [] })).toBeUndefined();
  });
});
