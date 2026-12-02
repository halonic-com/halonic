import { sandboxStartCheckKey } from "@halonicjs/app";
import { AgentsHostService } from "@halonicjs/studio-feature-agents/api";
import { ItemChatService, ShowInChatService } from "@halonicjs/studio-feature-assistant/api";
import { FilesHostService } from "@halonicjs/studio-feature-files/api";
import { InboxViewStateService } from "@halonicjs/studio-feature-inbox/api";
import { RunsListService, RunsSourceService } from "@halonicjs/studio-feature-runs/api";
import { defineFeature, FilesWithErrorsService } from "@halonicjs/studio-shell";
import { WorkflowGuideService, WorkflowReviewService, WorkflowsHostService } from "./api.ts";
import { failureReason, searchWords } from "./list/list-words.ts";
import { requestNewWorkflow } from "./list/new-request.ts";
import { WorkflowsStore, WorkflowsStoreService } from "./list/workflows-store.ts";

/**
 * The Workflows feature: the Workflows list with its New workflow dialog, and the `workflow` item
 * kind. The canvas, step cards, Configuration, Tests and starting a run land in the next pull
 * requests; the interface other features use is in `api.ts`.
 */
export const workflowsFeature = defineFeature({
  id: "workflows",
  title: "Workflows",
  needs: [WorkflowsHostService, RunsSourceService, RunsListService],
  // The list reads by range through the store, which a headless app drives as well.
  provides: [WorkflowsStoreService],
  // The docked run card notes its run in the Inbox, which then leaves it out of its news.
  // Run is unavailable while the sandbox can't start, for a workflow whose steps need it.
  // A guide, such as the first run's, shows its card on a workflow's page.
  // The problems band names another file that stops a run from the shared list of files with errors.
  // A workflow file that didn't load keeps its row, which opens and deletes the file itself (C348).
  wants: [
    InboxViewStateService,
    sandboxStartCheckKey,
    WorkflowGuideService,
    FilesWithErrorsService,
    // For the confirm-again Callout of an agent on hold (agents.confirm-again.run-controls).
    AgentsHostService,
    FilesHostService,
    // Show in chat in a row's and the page's ⋮ (assistant.chat.show-in-chat).
    ShowInChatService,
    // New workflow's "Describe it to the Assistant instead ›" (assistant.chat.describe), and the
    // chat on the left of the workflow's page (flow-assistant 2.4).
    ItemChatService,
    // The assistant's changes to review; where the app has none, the page shows no bar.
    WorkflowReviewService,
  ],
  register(studio) {
    studio.services.provide(
      WorkflowsStoreService,
      (services) =>
        new WorkflowsStore(services.get(WorkflowsHostService), (error) => failureReason(error)),
    );
    studio.places.add({
      id: "workflows",
      view: "WorkflowsPage",
      load: () => import("./list/workflows-page.tsx"),
    });
    studio.itemKinds.add({
      kind: "workflow",
      label: "Workflow",
      icon: "workflows",
      place: "workflows",
      open: { view: "WorkflowPage", load: () => import("./page/workflow-item.tsx") },
      tab: {
        describe: (item, context) => ({
          label:
            context.services.get(WorkflowsHostService).nameOf({ hubId: item.hub, id: item.id }) ??
            item.id,
        }),
        exists: () => true,
        // The tab opens with the id when the host hasn't read the workflow yet; the window names
        // it again once the host says it has (L14, HAL-12730).
        subscribe: (listener, context) =>
          context.services.get(WorkflowsHostService).subscribe(listener),
      },
    });
    studio.search.addProvider({
      id: "workflows",
      title: searchWords.title,
      order: 20,
      search: async (query, context) => {
        const needle = query.trim().toLowerCase();
        if (needle === "") return [];
        const host = context.services.get(WorkflowsHostService);
        const listings = await host.list();
        return listings
          .filter((each) =>
            [each.name, each.id, each.description ?? ""].some((text) =>
              text.toLowerCase().includes(needle),
            ),
          )
          .map((each) => {
            const hubName = host.hubs().find((hub) => hub.id === each.hubId)?.name ?? each.hubId;
            return {
              item: { kind: "workflow", hub: each.hubId, id: each.id },
              label: each.name,
              detail: searchWords.detail(hubName),
              hubName,
              ...(each.description === undefined ? {} : { description: each.description }),
            };
          });
      },
    });
    studio.commands.add({
      id: "workflows.new",
      title: searchWords.newCommand,
      // A phone doesn't edit workflows (UX 10.15), so its Search sheet doesn't offer it.
      phone: false,
      run: (context) => {
        if (context.openPlace === undefined) return;
        requestNewWorkflow();
        context.openPlace("workflows");
      },
    });
  },
});
