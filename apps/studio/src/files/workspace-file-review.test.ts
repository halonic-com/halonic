import { webCryptoDigest } from "@halonicjs/adapter-fs-tauri";
import { MemoryDefinitionStore } from "@halonicjs/adapter-memory";
import { type FileReview as ReviewOfFile, ReviewService } from "@halonicjs/app";
import { contentDigest } from "@halonicjs/std";
import type { FileReview } from "@halonicjs/studio-feature-files/api";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it, vi } from "vitest";
import { WorkspaceFileReview, type WorkspaceFileReviewParts } from "./workspace-file-review.ts";

const notesPath = "notes/acme.md";
const otherPath = "notes/other.md";
const card = { chatId: "c1", cardId: "k1" };
const notes = "# Acme\nOld line\nLast line\n";
const changed = "# Acme\nNew line\nLast line\n";

/** A file review over a review service on an in-memory workspace holding `files`. */
function setup(files: Record<string, string>) {
  const store = new MemoryDefinitionStore(files);
  const review = new ReviewService({
    store,
    records: new MemoryDefinitionStore(),
    digest: webCryptoDigest,
    isTrusted: () => true,
  });
  const host = new WorkspaceFileReview({ review });
  /** The assistant writes `content` to `path`, as `propose_file` does. */
  const seen = { ...files };
  const propose = async (path: string, content: string) => {
    const old = seen[path];
    const expected = old === undefined ? "absent" : await contentDigest(old, webCryptoDigest);
    const outcome = await review.propose({ path, content, expected, card });
    expect(outcome.status).toBe("written");
    seen[path] = content;
  };
  const changes = async (path = notesPath): Promise<FileReview> => {
    const found = await host.changesIn(path);
    if (found === null) throw new Error("no changes to review");
    return found;
  };
  return { store, host, propose, changes };
}

verifies("studio.workspace-file-review", () => {
  describe("WorkspaceFileReview", () => {
    it("gives one part per run of changed lines, 1-based, with the removed lines", async () => {
      const { host, propose, changes } = setup({ [notesPath]: notes });
      expect(await host.changesIn(notesPath)).toBeNull();
      await propose(notesPath, changed);
      const review = await changes();
      expect(review).toMatchObject({ path: notesPath, created: false });
      expect(review.parts).toEqual([{ line: 2, added: 1, removed: ["Old line"] }]);
    });

    it("says the assistant created a file it wrote anew", async () => {
      const { propose, changes } = setup({});
      await propose(notesPath, "# Acme\n");
      const review = await changes();
      expect(review.created).toBe(true);
      expect(review.parts).toEqual([{ line: 1, added: 1, removed: [] }]);
    });

    it("rejects one part, so the file has its line back and nothing to review", async () => {
      const { store, host, propose, changes } = setup({ [notesPath]: notes });
      await propose(notesPath, changed);
      const review = await changes();
      const decided = await host.reject({ kind: "part", review, part: 0 });
      expect(decided.status).toBe("done");
      expect(await store.read(notesPath)).toBe(notes);
      expect(await host.changesIn(notesPath)).toBeNull();
    });

    it("answers stale for a part read before the file changed", async () => {
      const { host, propose, changes } = setup({ [notesPath]: notes });
      await propose(notesPath, changed);
      const old = await changes();
      await propose(notesPath, changed.replace("New", "Newer"));
      expect(await host.accept({ kind: "part", review: old, part: 0 })).toEqual({
        status: "stale",
      });
      expect(
        await host.accept({ kind: "part", review: { ...old, seen: "made up" }, part: 0 }),
      ).toEqual({
        status: "stale",
      });
    });

    it("accepts all of a file, and its undo puts the changes back to review", async () => {
      const { host, propose, changes } = setup({ [notesPath]: notes });
      await propose(notesPath, changed);
      const decided = await host.accept({ kind: "file", path: notesPath });
      if (decided.status !== "done") throw new Error("not decided");
      expect(await host.changesIn(notesPath)).toBeNull();
      expect(await decided.undo()).toBe("done");
      expect((await changes()).parts).toHaveLength(1);
    });

    it("answers held for Reject all of a file that changed outside Halonic, and leaves it", async () => {
      const { store, host, propose } = setup({ [notesPath]: notes });
      await propose(notesPath, changed);
      const outside = "# Acme\nSomeone else's line\n";
      // Straight into the store, as an editor outside Halonic writes, past the review's hook.
      await store.write(notesPath, outside);
      expect(await host.reject({ kind: "file", path: notesPath })).toEqual({ status: "held" });
      expect(await store.read(notesPath)).toBe(outside);
    });

    it("answers held for a part read after the file changed outside Halonic, and leaves it", async () => {
      const { store, host, propose, changes } = setup({ [notesPath]: notes });
      await propose(notesPath, changed);
      const outside = "# Acme\nSomeone else's line\n";
      await store.write(notesPath, outside);
      const review = await changes();
      expect(await host.accept({ kind: "part", review, part: 0 })).toEqual({ status: "held" });
      expect(await store.read(notesPath)).toBe(outside);
      expect(await host.filesToReview()).toEqual([notesPath]);
    });

    it("decides Accept all of a file that changed outside Halonic, and holds its undo", async () => {
      const { store, host, propose } = setup({ [notesPath]: notes });
      await propose(notesPath, changed);
      const outside = "# Acme\nSomeone else's line\n";
      await store.write(notesPath, outside);
      const decided = await host.accept({ kind: "file", path: notesPath });
      if (decided.status !== "done") throw new Error("not decided");
      expect(await store.read(notesPath)).toBe(outside);
      expect(await host.filesToReview()).toEqual([]);
      expect(await decided.undo()).toBe("held");
      expect(await host.filesToReview()).toEqual([]);
    });

    it("rejects only the part it names", async () => {
      const twoLines = "# Acme\nOld line\nMiddle\nOld end\n";
      const { store, host, propose, changes } = setup({ [notesPath]: twoLines });
      await propose(notesPath, "# Acme\nNew line\nMiddle\nNew end\n");
      const review = await changes();
      expect(review.parts.map((part) => part.line)).toEqual([2, 4]);
      expect((await host.reject({ kind: "part", review, part: 1 })).status).toBe("done");
      expect(await store.read(notesPath)).toBe("# Acme\nNew line\nMiddle\nOld end\n");
      expect((await changes()).parts).toEqual([{ line: 2, added: 1, removed: ["Old line"] }]);
    });

    it("lists the files to review, sorted", async () => {
      const { host, propose } = setup({ [notesPath]: notes, [otherPath]: notes });
      expect(await host.filesToReview()).toEqual([]);
      await propose(otherPath, changed);
      await propose(notesPath, changed);
      expect(await host.filesToReview()).toEqual([notesPath, otherPath]);
    });

    it("tells a file's watcher only about that file, and the watcher of all about each", async () => {
      const { host, propose } = setup({ [notesPath]: notes, [otherPath]: notes });
      const onNotes = vi.fn();
      const onAll = vi.fn();
      const stopNotes = host.subscribe(notesPath, onNotes);
      const stopAll = host.subscribeAll(onAll);
      await propose(otherPath, changed);
      expect(onNotes).not.toHaveBeenCalled();
      expect(onAll).toHaveBeenCalled();
      await propose(notesPath, changed);
      expect(onNotes).toHaveBeenCalled();
      stopNotes();
      stopAll();
    });

    it("counts a file the assistant deleted as none", async () => {
      const deleted: ReviewOfFile = {
        path: otherPath,
        card,
        baseline: notes,
        seen: "sha256:acme",
        deleted: true,
        parts: [],
      };
      const review: WorkspaceFileReviewParts["review"] = {
        changesIn: async (path) => (path === otherPath ? deleted : null),
        itemsWithChangesToReview: async () => [{ path: otherPath, card }],
        accept: vi.fn(),
        reject: vi.fn(),
        restore: vi.fn(),
        onDidChange: () => () => undefined,
      };
      const host = new WorkspaceFileReview({ review });
      expect(await host.changesIn(otherPath)).toBeNull();
      expect(await host.filesToReview()).toEqual([]);
    });
  });
});
