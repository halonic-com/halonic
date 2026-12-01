import { verifies } from "@halonicjs/testing-spec";
import { expect, test, vi } from "vitest";
import { now } from "../merge-control/merge-control.test-helper.ts";
import { type MergeControlApi, mergeControlPass } from "./merge-control-job.ts";
import { passLock } from "./merge-control-lock.ts";
import { type MergeReaderApi, mergeFactsReader } from "./merge-control-reader.ts";

/** The host's error for a secret the plugin lost, with a stand-in for a value it must never repeat. */
const unbound = "Secret is not bound to plugin (ghs_must_never_show)";

function unboundContext(config: Record<string, unknown>) {
  const stored = new Map<string, unknown>();
  const lines: string[] = [];
  const fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }));
  const plainFetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }));
  const state = {
    get: async (key: { stateKey: string }) => stored.get(key.stateKey) ?? null,
    set: async (key: { stateKey: string }, value: unknown) => {
      stored.set(key.stateKey, value);
    },
  };
  const ctx = {
    config: { get: async () => config },
    secrets: { resolve: vi.fn(async () => Promise.reject(new Error(unbound))) },
    http: { fetch },
    issues: { list: vi.fn(async () => []), relations: { get: vi.fn() } },
    logger: { info: (line: string) => lines.push(line), error: (line: string) => lines.push(line) },
  };
  const read = mergeFactsReader(ctx as unknown as MergeReaderApi, plainFetch);
  const pass = (companyId: string) =>
    mergeControlPass(
      ctx as unknown as MergeControlApi,
      passLock(state as never),
      companyId,
      now,
      read,
    );
  return { pass, fetch, plainFetch, stored, lines };
}

verifies("paperclip.merge-control-api-budget", () => {
  test("an unbound githubToken stops the pass before any GitHub call, named once per start, never its value", async () => {
    const fake = unboundContext({
      githubToken: { type: "secret_ref", secretId: "secret-read" },
      mergeControl: { mode: "shadow" },
    });
    const first = await fake.pass("company-unbound");
    const second = await fake.pass("company-unbound");
    expect(first).toEqual({
      degraded: true,
      summary:
        "Merge control: not configured: githubToken (empty, not bound to the plugin or unreadable)",
    });
    expect(second).toEqual(first);
    expect(fake.fetch).not.toHaveBeenCalled();
    expect(fake.plainFetch).not.toHaveBeenCalled();
    expect(fake.stored.size).toBe(0);
    expect(fake.lines.filter((line) => line.includes("runs no pass"))).toHaveLength(1);
    expect(fake.lines.join("\n")).not.toContain("ghs_must_never_show");
  });

  test("an empty githubToken setting is named the same way", async () => {
    const fake = unboundContext({ mergeControl: { mode: "shadow" } });
    const result = await fake.pass("company-empty");
    expect(result?.summary).toContain("not configured: githubToken");
    expect(fake.fetch).not.toHaveBeenCalled();
  });
});
