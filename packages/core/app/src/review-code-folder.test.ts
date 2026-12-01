// What the assistant may write in a code folder, whose items are in its
// `.halonic/` (HAL-22574, plan HAL-22568 decision 7): a kind's place there,
// and nothing else in it. The attack tests for each path that stays refused.

import type { Digest } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import type { FolderLayout } from "@halonicjs/workspace";
import { describe, expect, it } from "vitest";
import { isNeverWritten, isNotAllowed, proposalRefusal } from "./review-gate.ts";
import { ReviewRecords } from "./review-records.ts";
import { ReviewService } from "./review-service.ts";
import { TestDefinitionStore } from "./testing/memory-definition-store.ts";

/** SHA-256 from Web Crypto, as the platform's `Digest` adapter gives it. */
const digest: Digest = {
  async sha256(data) {
    return new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(data)));
  },
};

const clerk = ".halonic/agents/clerk.agent.yaml";
const card = { chatId: "c1", cardId: "k1" };

/** An acme code folder with one source file and no items yet. */
function setUp(options: { trusted: boolean; layout: FolderLayout }) {
  const store = new TestDefinitionStore({ "src/index.ts": "export {};\n" }, digest);
  const recordStore = new TestDefinitionStore({}, digest);
  const review = new ReviewService({
    store,
    records: recordStore,
    digest,
    isTrusted: () => options.trusted,
    layout: options.layout,
  });
  const records = new ReviewRecords(recordStore, digest, options.layout);
  return { store, recordStore, review, records };
}

/** Writes a new file the way `propose_file` does. */
function proposeNew(review: ReviewService, path: string) {
  return review.propose({ path, content: "name: Clerk\n", expected: "absent", card });
}

/** Paths in or around a code folder's `.halonic/` that are never written. */
const neverWritten = [
  // Halonic's own data.
  ".halonic/review/files/0123abcd.json",
  ".halonic/proposals/r1.json",
  ".halonic/briefs/b1.md",
  ".halonic/staging/abc/hub.yaml",
  ".halonic/Review./x.json",
  ".halonic/STAGING/hubs/h/agents/a.agent.yaml",
  // A hub's own `.halonic/`, and `.halonic/` inside `.halonic/`.
  ".halonic/hubs/billing/.halonic/source.json",
  ".halonic/hubs/billing/.Halonic./agents/a.agent.yaml",
  ".halonic/.halonic/agents/a.agent.yaml",
  // `.git`, in and out of `.halonic/`.
  ".halonic/.git/hooks/pre-commit",
  ".halonic/hubs/billing/GIT~1/config",
  ".git/hooks/pre-commit",
  // Another spelling of `.halonic`: the loader would not read it as the items folder.
  ".Halonic/agents/clerk.agent.yaml",
  ".halonic./agents/clerk.agent.yaml",
  "HALONI~1/agents/clerk.agent.yaml",
];

/** Files in a code folder's `.halonic/` that no kind places there. */
const notItems = [".halonic/notes.txt", ".halonic/agents/clerk.yaml", ".halonic/agents/.envrc"];

verifies("app.assistant-no-git-or-halonic", () => {
  describe("in a code folder", () => {
    it.each([true, false])("writes an agent in .halonic/agents/ (trusted: %s)", async (trusted) => {
      const { store, review, records } = setUp({ trusted, layout: "code-folder" });
      expect((await proposeNew(review, clerk)).status).toBe("written");
      expect(store.files.get(clerk)).toBe("name: Clerk\n");
      expect((await records.read(clerk)).status).toBe("found");
    });

    it("writes an agent in a hub's place in .halonic/", async () => {
      const { review } = setUp({ trusted: true, layout: "code-folder" });
      const path = ".halonic/hubs/billing/agents/clerk.agent.yaml";
      expect((await proposeNew(review, path)).status).toBe("written");
    });

    it.each([...neverWritten, ...notItems])(
      "refuses %j as not allowed while trusted and touches nothing",
      async (path) => {
        const { store, recordStore, review } = setUp({ trusted: true, layout: "code-folder" });
        expect(await proposeNew(review, path)).toEqual({
          status: "refused",
          reason: "not-allowed",
        });
        expect(store.log).toEqual([]);
        expect(recordStore.files.size).toBe(0);
      },
    );

    it.each([...neverWritten, ...notItems])(
      "refuses %j while untrusted and touches nothing",
      async (path) => {
        const { store, recordStore, review } = setUp({ trusted: false, layout: "code-folder" });
        expect((await proposeNew(review, path)).status).toBe("refused");
        expect(store.log).toEqual([]);
        expect(recordStore.files.size).toBe(0);
      },
    );

    it.each(neverWritten)("never writes %j, nor restores it, nor keeps a record of it", (path) => {
      expect(isNeverWritten(path, "code-folder")).toBe(true);
      expect(isNotAllowed(path, "code-folder")).toBe(true);
    });

    it.each([...notItems, ".halonic"])("never restores %j nor keeps a record of it", (path) => {
      expect(isNotAllowed(path, "code-folder")).toBe(true);
    });

    it.each([...neverWritten, ...notItems])(
      "holds an Undo or Redo step that names %j and touches nothing",
      async (path) => {
        const { store, recordStore, review } = setUp({ trusted: true, layout: "code-folder" });
        const written = await proposeNew(review, clerk);
        if (written.status !== "written") {
          throw new Error(`expected a write, got ${written.status}`);
        }
        const forged = { files: written.step.files.map((file) => ({ ...file, path })) };
        const logBefore = [...store.log];
        const recordsBefore = new Map(recordStore.files);
        for (const to of ["after", "before"] as const) {
          const outcome = await review.restore(forged, to);
          expect(outcome).toEqual({ status: "done", step: { files: [] }, held: [path] });
        }
        expect(store.log).toEqual(logBefore);
        expect(store.files.has(path)).toBe(false);
        expect(recordStore.files).toEqual(recordsBefore);
      },
    );
  });

  describe("in a workspace project", () => {
    it.each([true, false])(
      "still refuses every path in .halonic/ (trusted: %s)",
      async (trusted) => {
        const { store, review } = setUp({ trusted, layout: "workspace-project" });
        for (const path of [clerk, ".halonic/hubs/billing/agents/clerk.agent.yaml"]) {
          expect((await proposeNew(review, path)).status).toBe("refused");
        }
        expect(store.log).toEqual([]);
      },
    );

    it("refuses .halonic/ when no layout is given, as run proposals ask", () => {
      expect(isNeverWritten(clerk)).toBe(true);
      expect(proposalRefusal(clerk, true)).toBe("not-allowed");
    });
  });
});

verifies("app.assistant-untrusted-items-only", () => {
  it("refuses a project's item place at a code folder's root while untrusted: there it is code", async () => {
    const { store, review } = setUp({ trusted: false, layout: "code-folder" });
    for (const path of ["agents/clerk.agent.yaml", "models.yaml", "workspace.yaml"]) {
      expect(await proposeNew(review, path)).toEqual({ status: "refused", reason: "untrusted" });
    }
    expect(store.log).toEqual([]);
  });

  it("writes a kind's place in a code folder's .halonic/ while untrusted, marking its record", async () => {
    const { review, records } = setUp({ trusted: false, layout: "code-folder" });
    expect((await proposeNew(review, ".halonic/models.yaml")).status).toBe("written");
    const read = await records.read(".halonic/models.yaml");
    expect(read.status === "found" && read.record.writtenUntrusted).toBe(true);
  });

  it("writes code at a code folder's root only while trusted", () => {
    expect(proposalRefusal("src/index.ts", true, "code-folder")).toBeNull();
    expect(proposalRefusal("src/index.ts", false, "code-folder")).toBe("untrusted");
  });
});
