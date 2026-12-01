import type { PlaceViewProps } from "@halonicjs/studio-shell";
import { ServedHomeHintService } from "../api.ts";
import { commandButtons } from "./inbox-page-parts.tsx";

/**
 * What the Inbox's rows open in this window: pages, run pages and the budget. The served Studio
 * has no run pages and no workspace settings, so its Inbox offers neither **Open run** nor
 * **Change budget** (HAL-17819): either would open nothing.
 */
export function windowOpeners(context: PlaceViewProps["context"]) {
  const { openItem, runCommand } = context;
  const commands = commandButtons(runCommand);
  if (context.services.find(ServedHomeHintService) !== undefined) {
    return { ...commands, openBudget: undefined, ...(openItem && { openPage: openItem }) };
  }
  return {
    ...commands,
    ...(openItem && {
      openPage: openItem,
      openRun: (hubId: string, runId: string) => openItem({ kind: "run", hub: hubId, id: runId }),
    }),
  };
}
