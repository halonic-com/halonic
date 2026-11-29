import {
  RunsList,
  RunsListService,
  type RunsSource,
  RunsSourceService,
} from "@halonicjs/studio-feature-runs/api";
import {
  createShell,
  defineFeature,
  type FolderFactsSource,
  type ServiceKey,
  type ServiceTarget,
  StudioWindow,
  StudioWorkspace,
} from "@halonicjs/studio-shell";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { type WorkflowsHost, WorkflowsHostService, type WorkflowView } from "../../src/api.ts";
import { workflowsFeature } from "../../src/feature.ts";

/**
 * The real Studio window on the workflow page of "Review pull request", for halonic.dev
 * (HAL-21581): the workspace `my-notes`, the Library entry current in the rail and no row
 * current in the list column (none is while a workflow is open), the canvas with nothing
 * selected. The workflow is the site's own file (`src/examples/review-pull-request.workflow.yaml`
 * on the website's `develop`), as the app's `WorkspaceWorkflows.read` reads it, with agents named
 * Reviewer, Tester and Writer.
 *
 * The Workflows feature is the real one, with the Runs feature's real list of runs. The rail's
 * other entries, the Library's other places and the Studio | Files switch are stand-ins with
 * the real ids, names, icons and orders (each feature's `rail-entry.ts`), so the rail and the
 * list look as in the app; their pages are never opened here. There is no account row and no
 * status bar item: they show the person's account and computer, which a picture for the site
 * doesn't need.
 */
const hub = { id: "default", name: "Default" };
const ref = { hubId: hub.id, id: "review-pull-request" };

const workflow: WorkflowView = {
  ...ref,
  name: "Review pull request",
  initial: "summarise",
  steps: [
    {
      id: "summarise",
      type: "task",
      agent: "reviewer",
      prompt: "Summarise {{input.pr}}",
      promptIsData: false,
      output: "summary",
    },
    {
      id: "check",
      type: "task",
      agent: "tester",
      prompt: "Test {{input.pr}}",
      promptIsData: false,
      output: "tests",
    },
    {
      id: "approve",
      type: "wait",
      title: "Publish the review?",
      description: "Publish the review?",
      promptIsData: false,
    },
    {
      id: "publish",
      type: "task",
      agent: "writer",
      prompt: "Publish the review.",
      promptIsData: false,
    },
    { id: "done", type: "final", promptIsData: false },
  ],
  arrows: [
    { from: "summarise", to: "check" },
    { from: "check", to: "approve" },
    { from: "approve", to: "publish", event: "approve" },
    { from: "approve", to: "done", event: "reject" },
    { from: "publish", to: "done" },
  ],
  layout: {},
  agents: [
    { id: "reviewer", name: "Reviewer" },
    { id: "tester", name: "Tester" },
    { id: "writer", name: "Writer" },
  ],
};

const unchanged = async () => undefined;

/** The workspace's one workflow, without problems or runs; an edit changes nothing. */
const host: WorkflowsHost = {
  hubs: () => [hub],
  list: async () => [
    {
      ...ref,
      name: workflow.name,
      problems: { errors: 0, warnings: 0 },
      runs: { waiting: 0, running: 0 },
    },
  ],
  read: async () => workflow,
  configuration: async () => ({
    ...ref,
    name: workflow.name,
    initial: workflow.initial,
    stepIds: workflow.steps.map((step) => step.id),
    file: "hubs/default/workflows/review-pull-request.workflow.yaml",
    problems: [],
  }),
  tests: async () => ({ cases: [] }),
  startRun: async () => ({ runId: "run_site" }),
  addStep: async () => "step",
  resetLayout: unchanged,
  rename: unchanged,
  changeStep: unchanged,
  changeArrows: unchanged,
  nameOf: () => workflow.name,
  subscribe: () => () => undefined,
  create: async () => ref,
};

/** No runs yet. */
const runs: RunsSource = {
  list: async () => [],
  log: async () => [],
  workflow: () => ({ name: workflow.name, stepDescription: () => undefined }),
  routine: () => undefined,
  runnableWorkflows: async () => [{ ...ref, name: workflow.name, command: ref.id }],
  providerKind: () => undefined,
  currency: () => "EUR",
  monthlyBudget: () => undefined,
  subscribe: () => () => undefined,
};

const blank = { view: "Blank", load: async () => ({ Blank: () => null }) };

/** The entries and places the app's other features add, as they add them. */
const standIns = defineFeature({
  id: "site-stand-ins",
  title: "Stand-ins",
  register(studio) {
    studio.rail.add({
      id: "library",
      label: "Library",
      icon: "library",
      order: 20,
      holds: ["library", "agents", "workflows", "routines"],
      opens: "library",
      shows: (facts) => facts.hasItems,
    });
    studio.rail.add({
      id: "messenger",
      label: "Messenger",
      icon: "messenger",
      order: 30,
      holds: ["messenger", "overview", "team"],
      opens: undefined,
      shows: (facts) => facts.hasItems,
    });
    studio.rail.add({
      id: "inbox",
      label: "Inbox",
      icon: "inbox",
      order: 40,
      holds: ["inbox"],
      opens: "inbox",
      shows: (facts) => facts.hasItems || facts.waitingCount > 0,
    });
    studio.rail.add({
      id: "runs",
      label: "Runs",
      icon: "runs",
      order: 50,
      holds: ["runs"],
      opens: "runs",
      shows: (facts) => facts.hasItems || facts.runsRecorded,
    });
    studio.rail.add({
      id: "changes",
      label: "Changes",
      icon: "changes",
      order: 60,
      holds: ["changes", "pull-requests"],
      opens: "changes",
      shows: () => true,
    });
    for (const id of ["library", "agents", "routines", "inbox", "runs", "changes"] as const) {
      studio.places.add({ id, ...blank });
    }
    studio.sidebarViews.add({ id: "files", order: 1, label: "Files", ...blank });
  },
});

/** A workspace project with items and git, and no runs or questions yet. */
const facts: FolderFactsSource = {
  facts: {
    kind: "workspace-project",
    hasItems: true,
    hasCodeFolderInside: false,
    git: "repository",
    runsRecorded: false,
    waitingCount: 0,
  },
  subscribe: () => () => undefined,
};

const given = new Map<string, unknown>([
  [WorkflowsHostService.name, host],
  [RunsSourceService.name, runs],
  [RunsListService.name, new RunsList(runs)],
]);

/** The workspace's services: the three above, and what the features build from them. */
class Services implements ServiceTarget {
  readonly #services = new Map(given);
  provide<Service>(key: ServiceKey<Service>, service: Service): Service {
    this.#services.set(key.name, service);
    return service;
  }
  get<Service>(key: ServiceKey<Service>): Service {
    if (!this.#services.has(key.name)) throw new Error(`"${key.name}" isn't provided.`);
    return this.#services.get(key.name) as Service;
  }
  has(key: ServiceKey<unknown>): boolean {
    return this.#services.has(key.name);
  }
}

const shell = createShell({
  features: [standIns, workflowsFeature],
  hostServices: [WorkflowsHostService, RunsSourceService, RunsListService],
});
const services = new Services();
shell.services.instantiate(services);
const workspace = new StudioWorkspace({
  toasts: shell.toasts,
  services,
  name: "my-notes",
  folderFacts: facts,
});
workspace.tabs.openHere({
  key: `workflow/${ref.hubId}/${ref.id}`,
  title: workflow.name,
  kind: "workflow",
});

const root = document.getElementById("root");
if (root === null) {
  throw new Error("The page needs its #root element (site-workflow.html).");
}
createRoot(root).render(
  <StrictMode>
    <StudioWindow
      shell={shell}
      workspace={workspace}
      host="desktop-app"
      platform="windows"
      language="en"
      switcher={{ workspace: { name: "my-notes", folder: "~/my-notes" }, menu: [] }}
    />
  </StrictMode>,
);
