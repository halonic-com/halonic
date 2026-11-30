import { sandboxStartCheckKey } from "@halonicjs/app";
import { engineWordsOf, type ItemViewProps } from "@halonicjs/studio-shell";
import {
  InstructionTrustHostService,
  RunFileSaveService,
  RunFilesService,
  RunStartHostService,
  VersionHistoryHostService,
} from "../api.ts";
import { RunsListService } from "../runs-list.ts";
import { openModelsOf } from "./open-models.ts";
import { openPluginOf } from "./open-plugin.ts";
import { runFileItem } from "./run-file-ref.ts";
import type { RunViewProps } from "./run-page.tsx";

/** The command that opens the workspace page at its Budget block (`features/workspace`). */
const openBudgetCommand = "workspace.open-budget";

/**
 * What a run's page draws its run with, from the shell's context: the run page and the run on
 * its canvas (`runs.run-canvas`) alike. A service the window doesn't have leaves its button out.
 */
export function runViewPropsOf({
  item,
  context,
  step,
  asked,
}: Pick<ItemViewProps, "item" | "context" | "step" | "asked">): RunViewProps {
  const { openPlace, openItem } = context;
  const instructionTrust = context.services.find(InstructionTrustHostService);
  const sandboxStartCheck = context.services.find(sandboxStartCheckKey);
  const runStart = context.services.find(RunStartHostService);
  const list = context.services.get(RunsListService);
  const versionHistory = context.services.find(VersionHistoryHostService);
  const fileSave = context.services.find(RunFileSaveService);
  const openModels = openModelsOf(context);
  const openPlugin = openPluginOf(context);
  const canReadFiles = context.services.find(RunFilesService) !== undefined;
  return {
    list,
    runId: item.id,
    engine: engineWordsOf(context),
    ...(step === undefined ? {} : { step }),
    ...(asked === undefined ? {} : { asked }),
    ...(instructionTrust === undefined ? {} : { instructionTrust }),
    ...(sandboxStartCheck === undefined ? {} : { sandboxStartCheck }),
    announce: (line) => context.announcer.announce(line),
    announceState: (key, text) => context.announcer.announceState(key, text),
    ...(openModels === undefined ? {} : { openModels }),
    ...(openPlugin === undefined ? {} : { openPlugin }),
    ...(context.runCommand === undefined
      ? {}
      : { openBudget: () => void context.runCommand?.(openBudgetCommand) }),
    ...(runStart === undefined ? {} : { runStart }),
    ...(versionHistory === undefined ? {} : { versionHistory }),
    ...(fileSave === undefined ? {} : { fileSave }),
    ...(openPlace === undefined
      ? {}
      : {
          goToRuns: () => openPlace("runs"),
          reviewInInbox: () => {
            list.reviewInInbox(item.id);
            openPlace("inbox");
          },
        }),
    ...(openItem === undefined
      ? {}
      : {
          openRun: (runId: string) => openItem({ kind: "run", hub: item.hub, id: runId }),
          ...(canReadFiles
            ? { openFile: (name: string) => openItem(runFileItem(item.hub, item.id, name)) }
            : {}),
        }),
  };
}
