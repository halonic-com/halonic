import { modulesLoadedBy, rendererModules } from "@halonicjs/testing-headless-app";
import { describe, expect, it } from "vitest";
import { WorkflowsStore } from "../list/workflows-store.ts";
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
    const { events } = await run();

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
    const reasons: string[] = [];
    store.watch(
      () => undefined,
      (reason) => reasons.push(reason),
    );

    fail = true;
    acme.rename("reply", "Acme reply, again");
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(reasons).toEqual(["The disk is full."]);
  });
});
