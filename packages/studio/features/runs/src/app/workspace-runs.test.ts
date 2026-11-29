import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { fakeSource } from "../source.test-helper.ts";
import { summaryWith } from "../summary.test-helper.ts";
import { AllRunsService } from "./all-runs-feed.ts";
import {
  folderName,
  runsFeedOf,
  WorkspaceRunsService,
  workspaceRunsFeed,
} from "./workspace-runs.ts";

const real = summaryWith({ id: "run_a_7k2m9p", status: "completed" });
const test = summaryWith({ id: "run_t_3c4d5e", kind: "test", status: "completed" });

verifies("runs.list-column", () => {
  describe("workspaceRunsFeed", () => {
    it("lists the workspace's runs as the Runs app's rows, without its test runs", async () => {
      const feed = workspaceRunsFeed(fakeSource([real, test]).source, "acme-ops");
      await feed.refresh();

      expect(feed.state.rows.map((row) => [row.id, row.where])).toEqual([
        ["run_a_7k2m9p", "acme-ops"],
      ]);
      expect(feed.state.rows[0]?.item).toEqual({ kind: "run", hub: "acme", id: "run_a_7k2m9p" });
      expect(feed.state.loaded).toBe(true);
    });

    it("reads them again when a run starts, while the page listens", async () => {
      const fake = fakeSource([]);
      const feed = workspaceRunsFeed(fake.source, "acme-ops");
      let listed = () => {};
      const started = new Promise<void>((resolve) => {
        listed = resolve;
      });
      const stop = feed.subscribe(() => {
        if (feed.state.rows.length > 0) listed();
      });
      await feed.refresh();
      expect(feed.state.rows).toEqual([]);

      fake.change([real]);
      await started;

      expect(feed.state.rows.map((row) => row.id)).toEqual(["run_a_7k2m9p"]);
      stop();
    });
  });

  describe("runsFeedOf", () => {
    it("takes the app's runs where it provides them, else the workspace's own", () => {
      const app = workspaceRunsFeed(fakeSource([]).source, "app");
      const own = workspaceRunsFeed(fakeSource([]).source, "own");
      const lookup = (provided: boolean) => ({
        find: (key: unknown) => (provided && key === AllRunsService ? app : undefined),
        get: (key: unknown) => (key === WorkspaceRunsService ? own : undefined),
      });

      expect(runsFeedOf(lookup(true) as never)).toBe(app);
      expect(runsFeedOf(lookup(false) as never)).toBe(own);
    });
  });

  describe("folderName", () => {
    it("names the workspace by its folder's last part, on Windows too, else by nothing", () => {
      expect(folderName("/srv/acme/acme-ops/")).toBe("acme-ops");
      expect(folderName("acme\\acme-ops\\")).toBe("acme-ops");
      expect(folderName(undefined)).toBe("");
    });
  });
});
