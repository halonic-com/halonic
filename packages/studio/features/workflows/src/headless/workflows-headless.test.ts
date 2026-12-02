import type { ListChange } from "@halonicjs/app";
import { modulesLoadedBy, rendererModules } from "@halonicjs/testing-headless-app";
import { describe, expect, it } from "vitest";
import type { WorkflowListing } from "../api.ts";
import { type WorkflowItem, WorkflowsStore } from "../list/workflows-store.ts";
import { acmeHost, messageOf, run } from "./workflows-scenario.spec.ts";

const scenario = new URL("./workflows-scenario.spec.ts", import.meta.url);

describe("the Workflows feature, headless", () => {
  it("reads one range of the list, opens that workflow and starts its run", async () => {
    const { page, opened, runId } = await run();

    expect(page).toEqual({
      items: [
        {
          id: "acme/reply",
          ref: { hubId: "acme", id: "reply" },
          name: "Acme reply",
          problems: { errors: 0, warnings: 0 },
          runs: { waiting: 0, running: 0 },
        },
      ],
      start: 1,
      total: 3,
      newer: "acme/reply",
      older: "acme/reply",
    });
    expect(opened).toMatchObject({ kind: "ready", value: { id: "reply", name: "Acme reply" } });
    expect(runId).toBe("run-1");
  });

  it("says a change by id, not with the whole list", async () => {
    const { events, failures } = await run();

    expect(failures).toEqual([]);
    expect(events).toEqual([
      {
        name: "workflows.changed",
        payload: {
          list: "workflows",
          total: 3,
          added: [],
          updated: [expect.objectContaining({ id: "acme/reply", name: "Acme reply, kindly" })],
          removed: [],
        },
      },
    ]);
  });

  it("boots and runs in a fresh Node with no React or React DOM loaded", async () => {
    const loaded = await modulesLoadedBy(scenario);

    expect(
      loaded.some((url) => url.includes("/features/workflows/src/list/workflows-store.ts")),
    ).toBe(true);
    expect(rendererModules(loaded)).toEqual([]);
  }, 30_000);
});

describe("WorkflowsStore", () => {
  it("reads the workflows older than one, by cursor", async () => {
    const store = new WorkflowsStore(acmeHost().host, messageOf);

    const page = await store.page({ from: "older", cursor: "acme/triage", count: 5 });

    expect(page.items.map((item) => item.id)).toEqual(["acme/reply", "acme/invoice"]);
  });

  it("refuses to start a run where the app has no engine", async () => {
    const { startRun: _engine, ...withoutEngine } = acmeHost().host;
    const store = new WorkflowsStore(withoutEngine, messageOf);

    await expect(store.startRun({ hubId: "acme", id: "reply" }, {})).rejects.toThrow(
      "This app can't start runs",
    );
  });

  it("says why a refresh of the list failed", async () => {
    const acme = acmeHost();
    let fail = false;
    const store = new WorkflowsStore(
      {
        ...acme.host,
        list: () => (fail ? Promise.reject(new Error("The disk is full.")) : acme.host.list()),
      },
      messageOf,
    );
    const failed = Promise.withResolvers<string>();
    store.watch(() => undefined, failed.resolve);

    fail = true;
    acme.rename("reply", "Acme reply, again");

    expect(await failed.promise).toBe("The disk is full.");
  });

  it("keeps the newest read when an older one answers after it", async () => {
    const acme = acmeHost();
    const first = await acme.host.list();
    const reads: PromiseWithResolvers<readonly WorkflowListing[]>[] = [];
    const store = new WorkflowsStore(
      {
        ...acme.host,
        list: () => {
          const read = Promise.withResolvers<readonly WorkflowListing[]>();
          reads.push(read);
          return read.promise;
        },
      },
      messageOf,
    );
    const changes: ListChange<WorkflowItem>[] = [];
    store.watch((change) => changes.push(change), messageOf);
    const renamed = first.map((one) =>
      one.id === "reply" ? { ...one, name: "Acme reply, newer" } : one,
    );

    acme.rename("reply", "Acme reply, older");
    acme.rename("reply", "Acme reply, newer");
    const [older, newer] = reads;
    newer?.resolve(renamed);
    await newer?.promise;
    older?.resolve(first);
    await older?.promise;
    // Both answers' handlers have run once their promises settle and one more turn of microtasks.
    await Promise.resolve();

    expect(changes).toHaveLength(1);
    expect(changes[0]?.added.map((one) => one.item.name)).toContain("Acme reply, newer");
  });
});
