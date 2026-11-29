import { reviewServiceKey, type ServiceRegistry } from "@halonicjs/app";
import { VersionTestsService } from "@halonicjs/studio-feature-source-control/api";
import { WorkflowReviewService } from "@halonicjs/studio-feature-workflows/api";
import { workflowVersionTests } from "./workflow-version-tests.ts";
import { WorkspaceWorkflowReview } from "./workspace-workflow-review.ts";
import type { WorkspaceWorkflows } from "./workspace-workflows.ts";

/**
 * What other places need of the workspace's workflows: the assistant's changes to a workflow, for
 * its page's item bar and marks (AI changes 1.2), and Create version's tests line, how the
 * version's workflow tests last ended (checklist part 2, 2.6, HAL-14881).
 */
export function provideWorkflowItemServices(
  services: ServiceRegistry,
  workflows: WorkspaceWorkflows,
): void {
  const pathOf = (ref: Parameters<WorkspaceWorkflows["filePath"]>[0]) => workflows.filePath(ref);
  services.provide(
    WorkflowReviewService,
    new WorkspaceWorkflowReview({ review: services.get(reviewServiceKey), pathOf }),
  );
  services.provide(VersionTestsService, workflowVersionTests({ host: workflows, pathOf }));
}
