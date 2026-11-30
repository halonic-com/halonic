import type { FileKind, KindCheckProblem } from "../../kind.ts";
import { checkKeysIn } from "../../shared/key-in-value.ts";
import { Models } from "./schema.ts";

/** `models.yaml` at the workspace root. */
export const modelsKind: FileKind<Models> = {
  name: "models",
  about: "The model aliases agents use, each a provider's model with fallbacks and a price.",
  syntax: "yaml",
  schema: Models,
  places: [{ scope: "workspace", folder: "", name: "models.yaml" }],
  idFromPlace: "none",
  check: checkModels,
};

/**
 * An alias's `params` (and its free `extra` map) are sent to the provider,
 * and a cloud snapshot copies them into its run-definitions index, so a key
 * pasted there is refused like one in a provider's `options` (HAL-21373).
 */
function checkModels(models: Models): KindCheckProblem[] {
  return Object.entries(models.aliases).flatMap(([name, alias]) =>
    checkKeysIn(alias.params, ["aliases", name, "params"], "provider-option"),
  );
}
