import { type ServiceKey, serviceKey } from "@halonicjs/app";
import type { WorkflowsHost } from "./api.ts";

// Its own file, apart from `api.ts`, so a headless app reads the host without loading the
// screens that `api.ts` also exports.

/** The open workspace's workflows, provided by the app (`workflows.host`). */
export const WorkflowsHostService: ServiceKey<WorkflowsHost> =
  serviceKey<WorkflowsHost>("workflows.host");
