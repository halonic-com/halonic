import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runTrustCheck } from "@halonicjs/app";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SrtCanary } from "../src/canary.ts";
import { SrtSandbox } from "../src/srt-sandbox.ts";

/**
 * The trust check on the real fence (HAL-10552): `SrtSandbox` with its canary
 * passes on Linux and macOS. The network probes count a timeout as blocked,
 * so the check needs no internet. The Windows run is `srt-canary.windows.test.ts`.
 */
describe("the trust check of srt on the real fence", () => {
  let base: string;

  beforeAll(async () => {
    base = await mkdtemp(join(tmpdir(), "srt-canary-"));
  });

  afterAll(async () => {
    await rm(base, { recursive: true, force: true });
  });

  it("passes in a fenced session and leaves no box behind", async () => {
    const boxRoot = join(base, "data");
    const result = await runTrustCheck(new SrtSandbox(), new SrtCanary({ boxRoot }));
    expect(result).toEqual({ passed: true, nameLookupsLeave: false });
    expect(await readdir(boxRoot)).toEqual([]);
  });
});
