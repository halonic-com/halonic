import { copyFile, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it } from "vitest";
import { exitCode } from "../../exit-code.ts";
import { runCli } from "../../run-cli.ts";
import { captureIo } from "../../test/capture-io.ts";
import { removeTestFolder } from "../../test/remove-folder.ts";
import { tokensCommandWith } from "./command.ts";

const acme = resolve(import.meta.dirname, "../../../../../examples/acme");
const folders: string[] = [];

afterEach(async () => {
  await Promise.all(folders.splice(0).map(removeTestFolder));
});

async function tokens(args: readonly string[], today = "2026-11-29") {
  const io = captureIo(acme);
  const code = await runCli(["tokens", ...args], io, [tokensCommandWith({ today: () => today })]);
  return { code, out: io.stdout.join("\n"), err: io.stderr.join("\n") };
}

verifies("cli.commands.tokens.check", () => {
  it("lists the acme token due within 7 days as needing review", async () => {
    const result = await tokens(["check", "--dir", acme]);
    expect(result.code).toBe(exitCode.failed);
    expect(result.out).toContain(
      "support-mailbox (Acme Mail): review due 1 Dec 2026, needs review",
    );
    expect(result.out).not.toContain("reports-publisher");
  });

  it("gives each due token's metadata, due date, reason, days left and level in --json", async () => {
    const result = await tokens(["check", "--dir", acme, "--json"]);
    const json = JSON.parse(result.out) as { tokens: Record<string, unknown>[] };
    expect(json.tokens[0]).toMatchObject({
      name: "support-mailbox",
      provider: "Acme Mail",
      dueOn: "2026-12-01",
      reason: "review",
      daysLeft: 2,
      level: "review",
    });
  });

  it("lists every token, soonest first", async () => {
    const result = await tokens(["list", "--dir", acme]);
    expect(result.code).toBe(exitCode.ok);
    expect(result.out.indexOf("support-mailbox")).toBeLessThan(
      result.out.indexOf("reports-publisher"),
    );
  });

  it("says nothing is due when no token is near", async () => {
    const result = await tokens(["check", "--dir", acme], "2026-09-01");
    expect(result.code).toBe(exitCode.ok);
    expect(result.out).toContain("No token is due in the next 30 days.");
  });

  it('writes an expiry in September as "3 Sep" and says to review it soon', async () => {
    const folder = await mkdtemp(join(tmpdir(), "halonic-tokens-"));
    folders.push(folder);
    await copyFile(join(acme, "workspace.yaml"), join(folder, "workspace.yaml"));
    await writeFile(
      join(folder, "tokens.yaml"),
      "tokens:\n  - name: deploy-key\n    provider: GitHub\n    purpose: Deploys the site\n    owner: Acme\n    created: 2026-08-01\n    expires: 2026-09-03\n",
    );
    const result = await tokens(["check", "--dir", folder], "2026-08-20");
    expect(result.code).toBe(exitCode.ok);
    expect(result.out).toContain("deploy-key (GitHub): expires 3 Sep 2026, review soon");
  });

  it("refuses a secret-shaped value without repeating it", async () => {
    const folder = await mkdtemp(join(tmpdir(), "halonic-tokens-"));
    folders.push(folder);
    await copyFile(join(acme, "workspace.yaml"), join(folder, "workspace.yaml"));
    const key = `ghp_${"A1b2C3d4".repeat(4)}`;
    await writeFile(
      join(folder, "tokens.yaml"),
      `tokens:\n  - name: leak\n    provider: GitHub\n    purpose: ${key}\n    owner: Acme\n    created: 2026-09-01\n`,
    );
    const result = await tokens(["list", "--dir", folder]);
    expect(result.code).toBe(exitCode.usage);
    expect(result.err).toContain("github-token");
    expect(result.out + result.err).not.toContain(key);
  });
});
