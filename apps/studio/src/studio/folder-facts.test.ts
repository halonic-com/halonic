import type { InboxItem } from "@halonicjs/studio-feature-inbox/api";
import type { ChangesRead } from "@halonicjs/studio-feature-source-control/api";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FolderFactsFromServices } from "./folder-facts.ts";

/** A service with state that tells its listeners when the test changes it. */
class FakeState<State> {
  readonly #listeners = new Set<() => void>();
  state: State;
  constructor(state: State) {
    this.state = state;
  }
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }
  set(state: State): void {
    this.state = state;
    for (const listener of this.#listeners) listener();
  }
  get listening(): number {
    return this.#listeners.size;
  }
}

/** One listing of the folder's paths, which the test answers when it likes. */
interface Listing {
  readonly answered: Promise<unknown>;
  answer(paths: readonly string[]): void;
  fail(error: Error): void;
}

/** The folder's paths: each listing waits until the test answers it. */
class FakePaths extends FakeState<null> {
  readonly listings: Listing[] = [];
  /** The top-level folders git ignores; the `.gitignore` of the invented Acme folder. */
  readonly ignoredFolders = new Set<string>();
  ignored(folders: readonly string[]): Promise<ReadonlySet<string>> {
    return Promise.resolve(new Set(folders.filter((name) => this.ignoredFolders.has(name))));
  }
  list(): Promise<readonly string[]> {
    const { promise, resolve, reject } = Promise.withResolvers<readonly string[]>();
    this.listings.push({ answered: promise.catch(() => undefined), answer: resolve, fail: reject });
    return promise;
  }
  /** Answers the newest listing with `paths` and waits until the facts took the answer in. */
  async answer(paths: readonly string[]): Promise<void> {
    const newest = this.listings.at(-1);
    if (newest === undefined) throw new Error("No listing was asked for.");
    newest.answer(paths);
    await newest.answered;
    // The git-ignore question after the listing takes a few turns of the event loop.
    for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
  }
  /** Says the files changed, as a keystroke or a new file does. */
  change(): void {
    this.set(null);
  }
}

/** A Google setup in the Acme Inbox; `fixed` ones stay to say so and don't wait. */
function setup(account: string, fixed = false): InboxItem {
  return {
    kind: "setup",
    key: `setup:google:${account}`,
    provider: "google",
    account,
    title: "Set up Google",
    progress: "Step 1 of 7",
    changedAt: "2026-11-27T10:00:00Z",
    fixed,
  };
}

function setUp() {
  const changes = new FakeState<{ read: ChangesRead | undefined }>({ read: undefined });
  const runs = new FakeState<{ runs: readonly unknown[] }>({ runs: [] });
  const inbox = new FakeState<{ items: readonly InboxItem[] }>({ items: [] });
  const paths = new FakePaths(null);
  /** The window: `set` brings it to the front. */
  const front = new FakeState(null);
  const facts = new FolderFactsFromServices({
    changes,
    runs,
    inbox,
    paths,
    front: (listener) => front.subscribe(listener),
  });
  let told = 0;
  const listen = () =>
    facts.subscribe(() => {
      told += 1;
    });
  return { changes, runs, inbox, paths, front, facts, listen, told: () => told };
}

verifies("studio.folder-facts", () => {
  describe("git state", () => {
    it.each([
      ["ready", "repository"],
      ["not-a-repository", "not-a-repository"],
      ["no-git", "no-git-program"],
      ["nested-repository", "inside-a-larger-repository"],
    ] as const)("names the history's %s as %s", (kind, expected) => {
      const folder = setUp();
      folder.listen();
      folder.changes.set({ read: kind === "ready" ? { kind, changes: [] } : { kind } });
      expect(folder.facts.facts.git).toBe(expected);
    });

    it("changes when history is turned on, without the window coming to the front", () => {
      const folder = setUp();
      folder.listen();
      folder.changes.set({ read: { kind: "not-a-repository" } });
      folder.changes.set({ read: { kind: "ready", changes: [] } });
      expect(folder.facts.facts.git).toBe("repository");
      expect(folder.told()).toBe(2);
    });

    it("keeps the last state while the history has no answer", () => {
      const folder = setUp();
      folder.listen();
      folder.changes.set({ read: { kind: "no-git" } });
      folder.changes.set({ read: undefined });
      expect(folder.facts.facts.git).toBe("no-git-program");
    });
  });

  describe("runs", () => {
    it("says runs are recorded once the Runs list has one, and tells the rail once", () => {
      const folder = setUp();
      folder.listen();
      folder.runs.set({ runs: [{}] });
      folder.runs.set({ runs: [{}, {}] });
      expect(folder.facts.facts.runsRecorded).toBe(true);
      expect(folder.told()).toBe(1);
    });

    it("shows a run that started before the rail listened as soon as it does", () => {
      const folder = setUp();
      folder.runs.state = { runs: [{}] };
      folder.listen();
      expect(folder.facts.facts.runsRecorded).toBe(true);
    });
  });

  describe("Inbox", () => {
    it("counts what waits, tells the rail once, and leaves a fixed setup out", () => {
      const folder = setUp();
      folder.listen();
      folder.inbox.set({ items: [setup("acme-1"), setup("acme-2", true)] });
      expect(folder.facts.facts.waitingCount).toBe(1);
      expect(folder.told()).toBe(1);
    });

    it("counts nothing without an Inbox", () => {
      const facts = new FolderFactsFromServices({
        changes: undefined,
        runs: undefined,
        inbox: undefined,
        paths: undefined,
      });
      expect(facts.facts).toEqual({
        kind: "workspace-project",
        hasItems: true,
        hasCodeFolderInside: false,
        git: "repository",
        runsRecorded: false,
        waitingCount: 0,
      });
    });
  });

  describe("code folder inside", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("spots a top-level folder no kind places, such as src/, and tells the rail once", async () => {
      const folder = setUp();
      folder.listen();
      await folder.paths.answer(["workspace.yaml", "src/index.ts", "src/refund.ts"]);
      expect(folder.facts.facts.hasCodeFolderInside).toBe(true);
      expect(folder.told()).toBe(1);
    });

    // `shell.rail-entry-announce`: the rail names no entry the first listing brings.
    it("is not settled until the first listing answers, then tells the rail once though nothing changed", async () => {
      const folder = setUp();
      folder.listen();
      expect(folder.facts.settled).toBe(false);
      await folder.paths.answer(["workspace.yaml"]);
      expect(folder.facts.settled).toBe(true);
      expect(folder.told()).toBe(1);
    });

    it("settles with the code folder of the first listing in one telling", async () => {
      const folder = setUp();
      folder.listen();
      await folder.paths.answer(["workspace.yaml", "src/index.ts"]);
      expect(folder.facts.settled).toBe(true);
      expect(folder.facts.facts.hasCodeFolderInside).toBe(true);
      expect(folder.told()).toBe(1);
    });

    it("leaves out the kinds' folders, hidden folders, node_modules and root files", async () => {
      const folder = setUp();
      folder.listen();
      await folder.paths.answer([
        "workspace.yaml",
        "README.md",
        "hubs/support/hub.yaml",
        "Library/tools/my-prs.tool.yaml",
        "providers/mock.yaml",
        "workflows/weekly-report.workflow.yaml",
        ".halonic/state.json",
        ".vscode/settings.json",
        "node_modules/left-pad/index.js",
      ]);
      expect(folder.facts.facts.hasCodeFolderInside).toBe(false);
    });

    it.each([
      "examples/refund-question.json",
      "integrations/acme-crm/index.ts",
      "files/agents/writer/draft.md",
    ])("counts %s, since no kind places a file there", async (path) => {
      const folder = setUp();
      folder.listen();
      await folder.paths.answer(["workspace.yaml", path]);
      expect(folder.facts.facts.hasCodeFolderInside).toBe(true);
    });

    // HAL-20673 rail flows, line 7: the window coming to the front lists the paths again.
    it("lists the paths again when the window comes to the front, so a folder made outside Studio shows", async () => {
      const folder = setUp();
      folder.listen();
      await folder.paths.answer(["workspace.yaml"]);
      vi.advanceTimersByTime(1000);
      folder.front.set(null);
      expect(folder.paths.listings).toHaveLength(2);
      await folder.paths.answer(["workspace.yaml", "src/index.ts"]);
      expect(folder.facts.facts.hasCodeFolderInside).toBe(true);
      // Once when the first listing settled the facts, once for the code folder.
      expect(folder.told()).toBe(2);
    });

    it("lists once when the focus and the page showing again come for one move to the front", async () => {
      const folder = setUp();
      folder.listen();
      await folder.paths.answer(["workspace.yaml"]);
      vi.advanceTimersByTime(1000);
      folder.front.set(null);
      folder.front.set(null);
      expect(folder.paths.listings).toHaveLength(2);
    });

    it("leaves out a top-level folder git ignores, such as dist/, while the folder is a repository", async () => {
      const folder = setUp();
      folder.paths.ignoredFolders.add("dist");
      folder.changes.set({ read: { kind: "ready", changes: [] } });
      folder.listen();
      await folder.paths.answer(["workspace.yaml", "dist/index.js"]);
      expect(folder.facts.facts.hasCodeFolderInside).toBe(false);
    });

    it("still counts a folder git doesn't ignore next to an ignored one", async () => {
      const folder = setUp();
      folder.paths.ignoredFolders.add("dist");
      folder.listen();
      await folder.paths.answer(["dist/index.js", "src/index.ts"]);
      expect(folder.facts.facts.hasCodeFolderInside).toBe(true);
    });

    it("doesn't ask git when the folder isn't a repository", async () => {
      const folder = setUp();
      folder.paths.ignoredFolders.add("dist");
      folder.changes.set({ read: { kind: "not-a-repository" } });
      folder.listen();
      await folder.paths.answer(["dist/index.js"]);
      expect(folder.facts.facts.hasCodeFolderInside).toBe(true);
    });

    it("lists again when the files change, at most once a second", async () => {
      const folder = setUp();
      folder.listen();
      await folder.paths.answer(["workspace.yaml"]);
      folder.paths.change();
      folder.paths.change();
      expect(folder.paths.listings).toHaveLength(1);
      vi.advanceTimersByTime(1000);
      expect(folder.paths.listings).toHaveLength(2);
      await folder.paths.answer(["workspace.yaml", "src/index.ts"]);
      expect(folder.facts.facts.hasCodeFolderInside).toBe(true);
    });

    it("uses only the newest listing's answer when an older one answers last", async () => {
      const folder = setUp();
      folder.listen();
      vi.advanceTimersByTime(1000);
      folder.paths.change();
      const [older, newer] = folder.paths.listings;
      newer?.answer(["src/index.ts"]);
      await newer?.answered;
      older?.answer(["workspace.yaml"]);
      await older?.answered;
      expect(folder.facts.facts.hasCodeFolderInside).toBe(true);
    });

    it("keeps the last answer and reports the error when the files can't be listed", async () => {
      const report = vi.spyOn(console, "error").mockImplementation(() => undefined);
      try {
        const folder = setUp();
        folder.listen();
        await folder.paths.answer(["src/index.ts"]);
        vi.advanceTimersByTime(1000);
        folder.paths.change();
        const failure = new Error("The folder can't be read.");
        const failed = folder.paths.listings[1];
        failed?.fail(failure);
        await failed?.answered;
        await Promise.resolve();
        expect(folder.facts.facts.hasCodeFolderInside).toBe(true);
        expect(report).toHaveBeenCalledWith(expect.any(String), failure);
      } finally {
        report.mockRestore();
      }
    });

    it("settles the facts when the first listing fails, so the rail isn't kept quiet", async () => {
      const report = vi.spyOn(console, "error").mockImplementation(() => undefined);
      try {
        const folder = setUp();
        folder.listen();
        const failed = folder.paths.listings[0];
        failed?.fail(new Error("The folder can't be read."));
        await failed?.answered;
        await Promise.resolve();
        expect(folder.facts.settled).toBe(true);
        expect(folder.told()).toBe(1);
      } finally {
        report.mockRestore();
      }
    });

    it("is settled from the start without a way to list the paths", () => {
      const facts = new FolderFactsFromServices({
        changes: undefined,
        runs: undefined,
        inbox: undefined,
        paths: undefined,
      });
      expect(facts.settled).toBe(true);
    });

    it("starts no listing that waits out the gap once the rail stopped listening", () => {
      const folder = setUp();
      const stop = folder.listen();
      folder.paths.change();
      stop();
      vi.advanceTimersByTime(1000);
      expect(folder.paths.listings).toHaveLength(1);
    });

    it("drops a listing's answer that comes after the rail stopped listening", async () => {
      const folder = setUp();
      const stop = folder.listen();
      stop();
      await folder.paths.answer(["src/index.ts"]);
      expect(folder.facts.facts.hasCodeFolderInside).toBe(false);
    });
  });

  describe("listening", () => {
    // HAL-20673 rail flows, line 7: the window coming to the front reads the facts again.
    it("reads its services again when the window comes to the front", () => {
      const folder = setUp();
      folder.listen();
      // A run recorded while the window was behind, which the Runs list didn't tell of.
      folder.runs.state = { runs: [{}] };
      folder.front.set(null);
      expect(folder.facts.facts.runsRecorded).toBe(true);
      expect(folder.told()).toBe(1);
    });

    it("stops listening to the window once the rail stops", () => {
      const folder = setUp();
      const stop = folder.listen();
      stop();
      folder.front.set(null);
      expect(folder.front.listening).toBe(0);
      expect(folder.paths.listings).toHaveLength(1);
    });

    it("keeps the same facts object while nothing changed", () => {
      const folder = setUp();
      folder.listen();
      const before = folder.facts.facts;
      folder.runs.set({ runs: [] });
      expect(folder.facts.facts).toBe(before);
    });

    it("stops listening to the history, the Runs list, the Inbox and the paths once the rail stops", () => {
      const folder = setUp();
      const stop = folder.listen();
      stop();
      expect(
        [folder.changes, folder.runs, folder.inbox, folder.paths].map(
          (service) => service.listening,
        ),
      ).toEqual([0, 0, 0, 0]);
    });
  });
});
