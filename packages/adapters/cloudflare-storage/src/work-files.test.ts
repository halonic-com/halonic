import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { chooseWorkFiles, overCapMessage, workFileLimits, workFilesOverCap } from "./work-files.ts";

const folder = "files/agents/writer";

verifies("cloudflare-storage.work-files", () => {
  describe("the files a cloud run copies into /work", () => {
    it("takes only the working folder's files, by their name inside /work", () => {
      const choice = chooseWorkFiles(
        [
          `${folder}/notes.md`,
          `${folder}/drafts/reply.md`,
          "files/agents/writer-old/notes.md",
          "files/agents/other/notes.md",
          "hubs/acme/hub.yaml",
          "hubs/acme/agents/writer.agent.yaml",
        ],
        folder,
      );

      expect(choice.files).toEqual([
        { path: `${folder}/drafts/reply.md`, name: "drafts/reply.md" },
        { path: `${folder}/notes.md`, name: "notes.md" },
      ]);
      expect(choice.leftOut).toEqual([]);
    });

    it("leaves out credential files, dot parts and odd names", () => {
      const left = [
        `${folder}/.env`,
        `${folder}/.claude/settings.json`,
        `${folder}/keys/prod.pem`,
        `${folder}/.ssh/id_ed25519`,
        `${folder}/deploy/.npmrc`,
        `${folder}/id_rsa`,
        `${folder}/line\nbreak.md`,
        `${folder}/back\\slash.md`,
      ];

      const choice = chooseWorkFiles([...left, `${folder}/notes.md`], folder);

      expect(choice.files.map((file) => file.name)).toEqual(["notes.md"]);
      expect([...choice.leftOut].sort()).toEqual([...left].sort());
    });

    it("keeps the first of two paths that differ only by case", () => {
      const choice = chooseWorkFiles([`${folder}/notes.md`, `${folder}/Notes.md`], folder);

      expect(choice.files.map((file) => file.name)).toEqual(["Notes.md"]);
      expect(choice.leftOut).toEqual([`${folder}/notes.md`]);
    });

    it("refuses a working folder in hubs/, a dot folder or outside the workspace", () => {
      for (const bad of ["hubs/acme", "files/.git", "../elsewhere", "/work"]) {
        expect(() => chooseWorkFiles([], bad)).toThrow(/can't be copied/);
      }
    });

    it("fits at the caps and is over them one past", () => {
      const file = (bytes: number) => ({ path: `${folder}/a.md`, bytes });
      const atCap = Array.from({ length: workFileLimits.files }, () => file(1));

      expect(workFilesOverCap(atCap)).toBeNull();
      expect(workFilesOverCap([file(workFileLimits.fileBytes)])).toBeNull();
      expect(workFilesOverCap([...atCap, file(1)])).toMatchObject({ files: 2_001 });
      expect(workFilesOverCap([file(workFileLimits.fileBytes + 1)])).toMatchObject({
        filesOverFileCap: 1,
      });
      const tenFull = Array.from({ length: 10 }, () => file(workFileLimits.fileBytes));
      expect(workFilesOverCap(tenFull)).toBeNull();
      expect(workFilesOverCap([...tenFull, file(1)])).toMatchObject({
        totalBytes: workFileLimits.totalBytes + 1,
      });
    });

    it("describes a copy over its caps without naming a file", () => {
      const over = workFilesOverCap([{ path: `${folder}/secret-plan.md`, bytes: 2_000_000 }]);

      const message = overCapMessage(over ?? { files: 0, totalBytes: 0, filesOverFileCap: 0 });

      expect(message).toContain("1 files over 1048576 bytes");
      expect(message).not.toContain("secret-plan");
    });
  });
});
