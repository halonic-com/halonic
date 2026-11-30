import { readFile, stat, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { OpenApproval } from "@halonicjs/ports";
import { encodeBase64url } from "@halonicjs/std";
import { verifies } from "@halonicjs/testing-spec";
import { afterAll, describe, expect, it } from "vitest";
import { FileConfirmerKeys } from "./confirmer-keys-store.ts";
import { FileOpenApprovals } from "./open-approvals-store.ts";
import { removeTempFolders, tempFolder } from "./temp-folder.test-helper.ts";

afterAll(removeTempFolders);

const approval: OpenApproval = {
  id: "approval-1",
  kind: "folder-trust",
  question: "Trust the folder acme-site?",
  digest: "a".repeat(64),
  expiresAt: "2026-12-01T10:00:00.000Z",
};

/** A fresh Ed25519 key pair, its public key as base64url. */
async function keyPair(): Promise<{ publicKey: string; sign: (text: string) => Promise<string> }> {
  const pair = (await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"])) as {
    publicKey: CryptoKey;
    privateKey: CryptoKey;
  };
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  return {
    publicKey: encodeBase64url(raw),
    sign: async (text) =>
      encodeBase64url(
        new Uint8Array(
          await crypto.subtle.sign("Ed25519", pair.privateKey, new TextEncoder().encode(text)),
        ),
      ),
  };
}

verifies("fs-node.approval-desk-files", () => {
  describe("FileOpenApprovals", () => {
    it("keeps approvals across stores, in a private file", async () => {
      const root = await tempFolder();
      await new FileOpenApprovals(root).put(approval);
      expect(await new FileOpenApprovals(root).list()).toEqual([approval]);
      expect(await new FileOpenApprovals(root).get("approval-1")).toEqual(approval);
      if (process.platform !== "win32") {
        expect((await stat(root)).mode & 0o777).toBe(0o700);
        expect((await stat(join(root, "open-approvals.json"))).mode & 0o777).toBe(0o600);
      }
    });

    it("removes an approval, and removing one that isn't open is no error", async () => {
      const store = new FileOpenApprovals(await tempFolder());
      await store.put(approval);
      await store.remove("approval-1");
      await store.remove("approval-1");
      expect(await store.list()).toEqual([]);
    });

    it("runs changes made together one after the other", async () => {
      const store = new FileOpenApprovals(await tempFolder());
      await Promise.all([
        store.put(approval),
        store.put({ ...approval, id: "approval-2" }),
        store.remove("approval-1"),
      ]);
      expect((await store.list()).map((open) => open.id)).toEqual(["approval-2"]);
    });

    it("refuses to keep an approval with a field too many", async () => {
      const store = new FileOpenApprovals(await tempFolder());
      const extra = { ...approval, command: "rm -rf" } as OpenApproval;
      await expect(store.put(extra)).rejects.toThrow(RangeError);
    });

    it("refuses a hand-edited file and a link", async () => {
      const root = await tempFolder();
      await writeFile(join(root, "open-approvals.json"), '[{"id":"x"}]\n');
      await expect(new FileOpenApprovals(root).list()).rejects.toThrow(/can't be read/);
      if (process.platform === "win32") return;
      const linked = await tempFolder();
      await symlink(join(root, "open-approvals.json"), join(linked, "open-approvals.json"));
      await expect(new FileOpenApprovals(linked).list()).rejects.toThrow(/can't be read/);
    });
  });

  describe("FileConfirmerKeys", () => {
    it("verifies a signature by the kept key only", async () => {
      const keys = new FileConfirmerKeys(await tempFolder());
      const confirmer = await keyPair();
      const other = await keyPair();
      expect(await keys.register(confirmer.publicKey)).toBe("registered");
      expect(await keys.verify("yes", await confirmer.sign("yes"))).toBe(true);
      expect(await keys.verify("no", await confirmer.sign("yes"))).toBe(false);
      expect(await keys.verify("yes", await other.sign("yes"))).toBe(false);
      expect(await keys.verify("yes", "not base64url!")).toBe(false);
    });

    it("lets the first key win: a second registration is taken", async () => {
      const root = await tempFolder();
      const first = await keyPair();
      const second = await keyPair();
      expect(await new FileConfirmerKeys(root).register(first.publicKey)).toBe("registered");
      expect(await new FileConfirmerKeys(root).register(second.publicKey)).toBe("taken");
      const keys = new FileConfirmerKeys(root);
      expect(await keys.verify("yes", await second.sign("yes"))).toBe(false);
      expect(await keys.verify("yes", await first.sign("yes"))).toBe(true);
      expect(JSON.parse(await readFile(join(root, "confirmer-key.json"), "utf8"))).toEqual({
        publicKey: first.publicKey,
      });
    });

    it("answers registered when the kept key is offered again, as on every start", async () => {
      const root = await tempFolder();
      const confirmer = await keyPair();
      expect(await new FileConfirmerKeys(root).register(confirmer.publicKey)).toBe("registered");
      expect(await new FileConfirmerKeys(root).register(confirmer.publicKey)).toBe("registered");
      expect(await new FileConfirmerKeys(root).register((await keyPair()).publicKey)).toBe("taken");
    });

    it("answers taken when another key was swapped into the key file", async () => {
      const root = await tempFolder();
      const confirmer = await keyPair();
      const swapped = await keyPair();
      expect(await new FileConfirmerKeys(root).register(confirmer.publicKey)).toBe("registered");
      await writeFile(
        join(root, "confirmer-key.json"),
        `${JSON.stringify({ publicKey: swapped.publicKey })}\n`,
      );
      expect(await new FileConfirmerKeys(root).register(confirmer.publicKey)).toBe("taken");
    });

    it("lets one of two racing registrations win", async () => {
      const keys = new FileConfirmerKeys(await tempFolder());
      const answers = await Promise.all([
        keys.register((await keyPair()).publicKey),
        keys.register((await keyPair()).publicKey),
      ]);
      expect(answers.sort()).toEqual(["registered", "taken"]);
    });

    it("verifies nothing while no key is kept, and refuses a key that isn't one", async () => {
      const keys = new FileConfirmerKeys(await tempFolder());
      const confirmer = await keyPair();
      expect(await keys.verify("yes", await confirmer.sign("yes"))).toBe(false);
      await expect(keys.register("c2hvcnQ")).rejects.toThrow(RangeError);
    });
  });
});
