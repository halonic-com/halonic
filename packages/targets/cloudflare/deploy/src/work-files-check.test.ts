import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { DeployError } from "./errors.ts";
import { checkWorkFiles } from "./work-files-check.ts";

/** A snapshot with the Acme workspace, a Claude Code agent `writer` in the hub `support`, and `files`. */
function snapshotWith(files: Readonly<Record<string, string>>): Record<string, string> {
  return {
    "workspace.yaml": "id: acme\nname: Acme\n",
    "hubs/support/hub.yaml": "id: support\nname: Support\n",
    "hubs/support/agents/writer.agent.yaml": "name: Writer\nharness: claude-code\n",
    ...files,
  };
}

verifies("deploy.work-files-check", () => {
  describe("the deploy's check of what cloud runs copy into /work", () => {
    it("warns the deployer of each file the copy leaves out, by path", async () => {
      const warnings = await checkWorkFiles(
        snapshotWith({
          "files/agents/writer/notes.md": "Call Acme.",
          "files/agents/writer/.drafts.md": "not copied",
          "files/agents/writer/keys/prod.pem": "not a real key",
        }),
      );

      expect(warnings).toEqual([
        "files/agents/writer: cloud runs don't copy these files into /work: files/agents/writer/.drafts.md, files/agents/writer/keys/prod.pem.",
      ]);
    });

    it("gives no warning when every file is copied", async () => {
      expect(await checkWorkFiles(snapshotWith({ "files/agents/writer/notes.md": "Hi" }))).toEqual(
        [],
      );
    });

    it("refuses a working folder over the caps, naming its largest files", async () => {
      const check = checkWorkFiles(
        snapshotWith({
          "files/agents/writer/big.md": "x".repeat(1_048_577),
          "files/agents/writer/small.md": "x",
        }),
      );

      await expect(check).rejects.toBeInstanceOf(DeployError);
      await expect(check).rejects.toMatchObject({ code: "work-files-over-cap" });
      await expect(check).rejects.toThrow(
        /files\/agents\/writer\/big\.md \(1048577 bytes\), files\/agents\/writer\/small\.md \(1 bytes\)/,
      );
    });

    it("leaves out of the caps and the warnings a private path the snapshot drops", async () => {
      const warnings = await checkWorkFiles(
        snapshotWith({
          "files/agents/writer/notes.md": "Call Acme.",
          "files/agents/writer/big~1.md": "x".repeat(1_048_577),
          "files/agents/writer/.git/config": "[core]",
        }),
      );

      expect(warnings).toEqual([]);
    });

    it("doesn't check the folder of an agent on a harness the Worker doesn't run", async () => {
      const warnings = await checkWorkFiles(
        snapshotWith({
          "hubs/support/agents/coder.agent.yaml": "name: Coder\nharness: codex\n",
          "files/agents/coder/big.md": "x".repeat(1_048_577),
          "files/agents/coder/.env": "KEY=not-real",
        }),
      );

      expect(warnings).toEqual([]);
    });
  });
});
