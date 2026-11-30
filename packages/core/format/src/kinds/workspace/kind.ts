import type { FileKind } from "../../kind.ts";
import { checkKeysIn } from "../../shared/key-in-value.ts";
import { WorkspaceSettings } from "./schema.ts";

/** `workspace.yaml` at the workspace root. */
export const workspaceKind: FileKind<WorkspaceSettings> = {
  name: "workspace",
  about: "The workspace's name, privacy, budget, defaults and assistant model.",
  syntax: "yaml",
  schema: WorkspaceSettings,
  places: [{ scope: "workspace", folder: "", name: "workspace.yaml" }],
  idFromPlace: "none",
  /*
   * The assistant's `params` are sent to the provider and copied into a
   * cloud snapshot's run-definitions index, like an agent's (HAL-21957).
   */
  check: (settings) =>
    checkKeysIn(settings.assistant?.params, ["assistant", "params"], "provider-option"),
};
