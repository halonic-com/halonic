import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runTrustCheck } from "@halonicjs/app";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SrtCanary } from "../src/canary.ts";
import { SrtSandbox } from "../src/srt-sandbox.ts";

/**
 * The trust check on native Windows srt (HAL-10552), run by the
 * `sandbox-windows` CI job after srt's Windows install. Name lookups leave
 * through the system's DNS service there, but a public DNS server asked
 * straight must still be blocked: a `dns-reachable` failure here is a real
 * finding, not a test to loosen. It works outside the user profile (RUNNER_TEMP
 * in CI), because the sandbox account cannot look inside that profile.
 */
describe("the trust check of native Windows srt", () => {
  let base: string;

  beforeAll(async () => {
    base = await mkdtemp(join(process.env["RUNNER_TEMP"] ?? tmpdir(), "srt-canary-"));
  });

  afterAll(async () => {
    await rm(base, { recursive: true, force: true });
  });

  it("passes in a fenced session, says name lookups leave and leaves no box behind", async () => {
    const boxRoot = join(base, "data");
    const result = await runTrustCheck(new SrtSandbox(), new SrtCanary({ boxRoot }));
    expect(result).toEqual({ passed: true, nameLookupsLeave: true });
    expect(await readdir(boxRoot)).toEqual([]);
  });
});
