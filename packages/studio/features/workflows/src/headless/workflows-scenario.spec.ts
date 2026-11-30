// A scenario, not a test file: `.spec.ts` keeps it test-only code that Vitest doesn't run itself.
// The headless test runs it, in Vitest and in a fresh Node.
import type { CommandSpec, ListChange, ListPage, ListRange } from "@halonicjs/app";
import { KindedError } from "@halonicjs/std";
// The React-free entry point, so the scenario boots without screens.
import { defineFeature } from "@halonicjs/studio-shell/feature";
import { type EmittedEvent, fakeService, HeadlessApp } from "@halonicjs/testing-headless-app";
import type { WorkflowListing, WorkflowRef, WorkflowsHost, WorkflowView } from "../api.ts";
import { WorkflowsHostService } from "../host-key.ts";
import {
  type OpenedWorkflow,
  type WorkflowItem,
  WorkflowsStore,
  WorkflowsStoreService,
} from "../list/workflows-store.ts";

type WorkflowsCommands = {
  "workflows.page": CommandSpec<ListRange, ListPage<WorkflowItem>>;
  "workflows.open": CommandSpec<WorkflowRef, OpenedWorkflow>;
  "workflows.start-run": CommandSpec<WorkflowRef, { readonly runId: string }>;
};
type WorkflowsEvents = { "workflows.changed": ListChange<WorkflowItem> };

/** A host in memory with Acme's three workflows, each `start → done`, that starts runs. */
export function acmeHost(): {
  readonly host: WorkflowsHost;
  rename(id: string, name: string): void;
} {
  let listings: WorkflowListing[] = ["triage", "reply", "invoice"].map((id) => ({
    hubId: "acme",
    id,
    name: `Acme ${id}`,
    problems: { errors: 0, warnings: 0 },
    runs: { waiting: 0, running: 0 },
  }));
  const listeners = new Set<() => void>();
  const viewOf = (ref: WorkflowRef): WorkflowView => {
    const listed = listings.find((one) => one.hubId === ref.hubId && one.id === ref.id);
    if (listed === undefined) throw new KindedError("not_found", "This workflow isn't there.");
    return {
      ...ref,
      name: listed.name,
      initial: "start",
      steps: [{ id: "start", type: "task" }],
      arrows: [],
      layout: {},
    };
  };
  let runs = 0;
  const host: WorkflowsHost = {
    hubs: () => [{ id: "acme", name: "Acme" }],
    list: async () => listings,
    read: async (ref) => viewOf(ref),
    nameOf: (ref) => listings.find((one) => one.hubId === ref.hubId && one.id === ref.id)?.name,
    configuration: () => Promise.reject(new Error("The scenario reads no configuration.")),
    tests: async () => ({ cases: [] }),
    startRun: async (ref) => {
      viewOf(ref);
      runs += 1;
      return { runId: `run-${runs}` };
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    create: () => Promise.reject(new Error("The scenario makes no workflows.")),
  };
  return {
    host,
    rename: (id, name) => {
      listings = listings.map((one) => (one.id === id ? { ...one, name } : one));
      for (const listener of listeners) listener();
    },
  };
}

/** A failed read's reason, as its error's message. */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The Workflows store as a feature with no screens, provided on the host. */
const workflowsHeadlessFeature = defineFeature({
  id: "workflows-headless",
  title: "Workflows",
  needs: [WorkflowsHostService],
  provides: [WorkflowsStoreService],
  register(studio) {
    studio.services.provide(
      WorkflowsStoreService,
      (services) => new WorkflowsStore(services.get(WorkflowsHostService), messageOf),
    );
  },
});

/** Answers once the workflow is read, or isn't. */
function opened(store: WorkflowsStore, ref: WorkflowRef): Promise<OpenedWorkflow> {
  const load = store.open(ref);
  return new Promise((resolve) => {
    const answer = () => {
      const now = load.snapshot();
      if (now.kind === "loading") return;
      stopListening();
      load.stop();
      resolve(now);
    };
    const stopListening = load.subscribe(answer);
    answer();
  });
}

/** The Workflows feature booted headless on {@link acmeHost}, bridged to its app's buses. */
export function bootWorkflows() {
  const acme = acmeHost();
  const app = HeadlessApp.boot<WorkflowsCommands, WorkflowsEvents>({
    features: [workflowsHeadlessFeature],
    fakes: [fakeService(WorkflowsHostService, acme.host)],
  });
  const store = app.service(WorkflowsStoreService);
  const failures: string[] = [];
  // Settles on the next change event or failed read, so a caller waits for it without a sleep.
  let answered = Promise.withResolvers<void>();
  const stopWatching = store.watch(
    (change) => {
      app.events.emit("workflows.changed", change);
      answered.resolve();
    },
    (reason) => {
      failures.push(reason);
      answered.resolve();
    },
  );
  app.commands.register("workflows.page", (range) => store.page(range));
  app.commands.register("workflows.open", (ref) => opened(store, ref));
  app.commands.register("workflows.start-run", async (ref) => ({
    runId: await store.startRun(ref, {}),
  }));
  return {
    app,
    rename: acme.rename,
    failures,
    /** Answers once the watch has read the list again after the last call. */
    nextAnswer: () => {
      answered = Promise.withResolvers<void>();
      return answered.promise;
    },
    stop: () => {
      stopWatching();
      return app.close();
    },
  };
}

/** What {@link run} saw: the range it read, the workflow it opened, its run and the events. */
export interface WorkflowsRun {
  readonly page: ListPage<WorkflowItem>;
  readonly opened: OpenedWorkflow;
  readonly runId: string;
  readonly events: readonly EmittedEvent[];
  readonly failures: readonly string[];
}

/**
 * Reads the second workflow of the list as a range of one, opens it, starts its run and renames
 * it. The headless test runs it in Vitest and in a fresh Node.
 */
export async function run(): Promise<WorkflowsRun> {
  const { app, rename, failures, nextAnswer, stop } = bootWorkflows();
  try {
    const page = await app.send("workflows.page", { from: "index", start: 1, count: 1 });
    const first = page.items[0];
    if (first === undefined) throw new Error("The range read no workflow.");
    const opened = await app.send("workflows.open", first.ref);
    const { runId } = await app.send("workflows.start-run", first.ref);
    const changed = nextAnswer();
    rename(first.ref.id, "Acme reply, kindly");
    await changed;
    return { page, opened, runId, events: app.emitted(), failures };
  } finally {
    await stop();
  }
}
