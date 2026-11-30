import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it } from "vitest";

// Vitest runs each package's tests from the package folder.
const repoRoot = resolve(process.cwd(), "../..");
const script = join(repoRoot, "infra/wsl-image/runtime-archive.sh");

/** The pin runtime-archive.sh writes. */
interface RuntimePin {
  version: string;
  sha256: string;
  size: number;
}

const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

/** An invented agent host executable holding `text`. */
function agentHost(text: string): string {
  const folder = mkdtempSync(join(tmpdir(), "acme-runtime-"));
  folders.push(folder);
  const exe = join(folder, "halonic-agent-host");
  writeFileSync(exe, text);
  return exe;
}

/** Packs `exe` with `release` into a new folder: the script's result and that folder. */
function pack(
  exe: string,
  release: string,
): { status: number | null; stderr: string; out: string } {
  const out = mkdtempSync(join(tmpdir(), "acme-runtime-out-"));
  folders.push(out);
  const result = spawnSync("bash", [script, exe, release, out], { encoding: "utf8" });
  return { status: result.status, stderr: result.stderr, out };
}

function pinIn(out: string): RuntimePin {
  return JSON.parse(readFileSync(join(out, "halonic-runtime.json"), "utf8")) as RuntimePin;
}

/** The commands that pack the runtime in `workflow`. */
function packLines(workflow: string): string[] {
  const text = readFileSync(join(repoRoot, ".github/workflows", workflow), "utf8");
  return text.split("\n").filter((line) => line.includes("runtime-archive.sh apps/"));
}

verifies("studio.runtime-version-by-content", () => {
  describe("the runtime's version", () => {
    it("is the release and the archive's hash, the same for the same bytes", () => {
      const exe = agentHost("acme agent host 1");
      const first = pack(exe, "0.1.2");
      const second = pack(exe, "0.1.2");
      expect(first.status, first.stderr).toBe(0);
      expect(second.status, second.stderr).toBe(0);
      const pin = pinIn(first.out);
      expect(pin.version).toBe(`0.1.2+${pin.sha256.slice(0, 12)}`);
      expect(pinIn(second.out)).toEqual(pin);
    });

    it("differs when the agent host does", () => {
      const first = pack(agentHost("acme agent host 1"), "0.1.2");
      const second = pack(agentHost("acme agent host 2"), "0.1.2");
      expect(pinIn(first.out).version).not.toBe(pinIn(second.out).version);
    });

    it.each([
      ["a build part", "0.1.2+0123456789ab"],
      ["nothing", ""],
      ["52 characters", `0.1.${"2".repeat(48)}`],
    ])("refuses a release with %s and writes no pin", (_case, release) => {
      const result = pack(agentHost("acme agent host 1"), release);
      expect(result.status).not.toBe(0);
      expect(existsSync(join(result.out, "halonic-runtime.json"))).toBe(false);
    });
  });

  it.each(["ci.yml", "release.yml", "studio-preview.yml"])(
    "%s gives the script the release without a commit",
    (workflow) => {
      const lines = packLines(workflow);
      expect(lines).toHaveLength(1);
      expect(lines.join("\n")).not.toContain("rev-parse");
    },
  );

  it("studio-preview.yml adds the commit only for a script without the version line", () => {
    const workflow = readFileSync(join(repoRoot, ".github/workflows/studio-preview.yml"), "utf8");
    const probe = /grep -qF '([^']+)' infra\/wsl-image\/runtime-archive\.sh \|\| version=/.exec(
      workflow,
    );
    expect(probe?.[1]).toBeDefined();
    expect(readFileSync(script, "utf8").split("\n")).toContain(probe?.[1]);
  });
});
