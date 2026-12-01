import type { StartRefusals } from "@halonicjs/adapter-workspace-engine-node";
import { plainText } from "../../messages/phrase.ts";
import { serveMessages } from "../../messages/serve.ts";

/** A served run's refusals, in `serve`'s words. `localOnlyChanged` also answers a chat turn. */
export function startRefusals(): StartRefusals {
  return {
    nothingLive: { message: plainText(serveMessages.noLiveVersion().phrase) },
    localOnlyChanged: { message: plainText(serveMessages.localOnlyChanged().phrase) },
  };
}
