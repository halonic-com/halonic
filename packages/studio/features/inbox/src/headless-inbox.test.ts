import { modulesLoadedBy, rendererModules } from "@halonicjs/testing-headless-app";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { run } from "./headless-inbox.spec.ts";

const scenario = new URL("./headless-inbox.spec.ts", import.meta.url);

verifies("inbox.ranged-reads", () => {
  it("lists one range of a filtered view, then approves and dismisses an item in it", async () => {
    const { page, approved, rejected, events, sent } = await run();

    expect(page).toMatchObject({ start: 0, total: 3, older: "r2:call-r2" });
    expect(page.items.map((row) => row.id)).toEqual(["r3:call-r3", "r2:call-r2"]);
    expect(page.items[0]).toEqual({
      id: "r3:call-r3",
      kind: "approval",
      title: "sorter wants to use create_note (notes)",
      runId: "r3",
      since: "2026-11-10T10:02:00.000Z",
    });
    expect(approved).toEqual({ id: "r3:call-r3", after: "continues" });
    expect(rejected).toEqual({ id: "r2:call-r2", after: "continues" });
    expect(sent).toEqual(["r3:approve", "r2:reject"]);
  });

  it("sends each change by id, never the whole list", async () => {
    const { events } = await run();

    expect(events.map((event) => event.name)).toEqual(["inbox.changed", "inbox.changed"]);
    expect(events.map((event) => event.payload)).toEqual([
      { list: "inbox", total: 2, added: [], updated: [], removed: ["r3:call-r3"] },
      { list: "inbox", total: 1, added: [], updated: [], removed: ["r2:call-r2"] },
    ]);
  });

  it("boots and runs in a fresh Node with no React or React DOM loaded", async () => {
    const loaded = await modulesLoadedBy(scenario);

    expect(loaded.some((url) => url.includes("/features/inbox/src/feature.ts"))).toBe(true);
    expect(rendererModules(loaded)).toEqual([]);
  }, 30_000);
});
