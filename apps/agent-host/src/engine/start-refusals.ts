import type { StartRefusals } from "@halonicjs/adapter-workspace-engine-node";

/**
 * Run and Run now's refusals in Studio's words (HAL-22248, HAL-22325). `localOnlyChanged`
 * also answers a chat turn, such as one in Try it (HAL-22558).
 */
export const startRefusals: StartRefusals = {
  nothingLive: {
    message: "Nothing is live yet, so there is nothing to run.",
    fix: "Create a first version, then try again.",
  },
  localOnlyChanged: {
    message:
      "Local only changed after the engine started, so the engine needs a restart to use it.",
    fix: "Quit Halonic and open it again, then try again.",
  },
};
