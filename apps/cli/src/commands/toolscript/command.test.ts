import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { exitCode } from "../../exit-code.ts";
import { runCli } from "../../run-cli.ts";
import { captureIo } from "../../test/capture-io.ts";
import { removeTestFolder } from "../../test/remove-folder.ts";
import { toolscriptCommand } from "./command.ts";

const tools = fileURLToPath(new URL("../../../../../examples/acme/tools", import.meta.url));
const sync = join(tools, "sync-release-variables.tool.ts");
const badEval = join(tools, "bad-eval.tool.ts");
const registry = join(tools, "registry.json");

let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "halonic-cli-toolscript-"));
});

afterEach(async () => {
  await removeTestFolder(folder);
});

async function run(args: string[]): Promise<{ code: number; text: string }> {
  const io = captureIo(folder);
  const code = await runCli(["toolscript", ...args], io, [toolscriptCommand]);
  return { code, text: io.stdout.join("\n") };
}

verifies("cli.commands.toolscript.check", () => {
  it("prints the P4 problem of bad-eval and exits 1", async () => {
    const { code, text } = await run(["check", badEval]);
    expect(code).toBe(exitCode.failed);
    expect(text).toContain("P4: eval is not allowed in a ToolScript");
  });

  it("passes the user script with the registry file and exits 0", async () => {
    const { code, text } = await run(["check", sync, "--registry", registry]);
    expect(code).toBe(exitCode.ok);
    expect(text).toContain("follows the ToolScript profile");
  });

  it("names a capability the registry lacks", async () => {
    const { code, text } = await run(["check", sync]);
    expect(code).toBe(exitCode.failed);
    expect(text).toContain("acme.set-variable@1 is not in the capability registry");
  });
});

verifies("cli.commands.toolscript.build", () => {
  it("writes the artifact to --out and prints its code hash", async () => {
    const out = join(folder, "sync.json");
    const { code, text } = await run(["build", sync, "--registry", registry, "--out", out]);
    const artifact = JSON.parse(await readFile(out, "utf8"));
    expect(code).toBe(exitCode.ok);
    expect(artifact.header.id).toBe("acme.sync-release-variables");
    expect(text).toContain(artifact.codeHash);
  });

  it("writes nothing for a script that fails the check", async () => {
    const out = join(folder, "bad.json");
    const { code, text } = await run(["build", badEval, "--out", out]);
    expect(code).toBe(exitCode.failed);
    expect(text).toContain("P4: eval is not allowed in a ToolScript");
    await expect(readFile(out, "utf8")).rejects.toThrow();
  });
});

verifies("cli.commands.toolscript.guide", () => {
  it("prints the numbered guide made from the header", async () => {
    const { code, text } = await run(["guide", sync, "--registry", registry]);
    expect(code).toBe(exitCode.ok);
    expect(text).toBe(
      [
        "Sync release variables",
        "",
        "Changes <name> on each repository.",
        "",
        "Risk: admin",
        "",
        "Have these ready:",
        "- repos: The repositories to change.",
        "- name: The variable's name.",
        "",
        "Do these steps in order, signed in with your own account:",
        "1. acme.set-variable@1 (repo: <repos[]>, name: <name>): Set <name> on <repos[]>.",
      ].join("\n"),
    );
  });
});

verifies("cli.commands.toolscript.dry-run", () => {
  it("lists the calls of each example and sends nothing", async () => {
    const { code, text } = await run(["test", sync, "--registry", registry]);
    expect(code).toBe(exitCode.ok);
    expect(text).toContain('1. acme.set-variable@1 {"repo":"acme/web","name":"RELEASE_CHANNEL"}');
    expect(text).toContain('2. acme.set-variable@1 {"repo":"acme/api","name":"RELEASE_CHANNEL"}');
    expect(text).toContain("Nothing was sent.");
  });

  it("fails when an example expects other calls, listing both", async () => {
    const source = (await readFile(sync, "utf8")).replace(
      'arguments: { repo: "acme/api"',
      'arguments: { repo: "acme/docs"',
    );
    const copy = join(folder, "changed.tool.ts");
    await writeFile(copy, source);
    const { code, text } = await run(["test", copy, "--registry", registry]);
    expect(code).toBe(exitCode.failed);
    expect(text).toContain("the calls differ from the header");
    expect(text).toContain('expected 2. acme.set-variable@1 {"repo":"acme/docs"');
  });

  describe("a script whose header has no examples", () => {
    it("fails and says so", async () => {
      const { code, text } = await run(["test", badEval]);
      expect(code).toBe(exitCode.failed);
      expect(text).toContain("P4");
    });
  });
});
