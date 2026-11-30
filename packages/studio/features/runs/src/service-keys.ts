// This package's service keys, apart from `api.ts` so a feature's `feature.ts` reaches them
// without the screens `api.ts` also exports. It is the `./service-keys` entry point and must stay
// React-free: a feature that wants these services boots headless (HAL-21562).
import { type ServiceKey, serviceKey } from "@halonicjs/app";
import type { RunsList } from "./runs-list.ts";

/** The open workspace's {@link RunsList}; the Runs feature provides it from `RunsSourceService`. */
export const RunsListService: ServiceKey<RunsList> = serviceKey<RunsList>("runs.list");
