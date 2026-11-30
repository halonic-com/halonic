import { type SandboxStartCheck, sandboxStartCheckKey } from "@halonicjs/app";
import { type EngineWords, engineWordsOf, type ItemViewProps } from "@halonicjs/studio-shell";
import {
  type InstructionTrustHost,
  InstructionTrustHostService,
  type RunFileSaveHost,
  RunFileSaveService,
  RunFilesService,
  type RunStartHost,
  RunStartHostService,
  type VersionHistoryHost,
  VersionHistoryHostService,
} from "../api.ts";
import { type RunsList, RunsListService } from "../runs-list.ts";
import { openModelsOf } from "./open-models.ts";
import { openPluginOf } from "./open-plugin.ts";
import { runFileItem } from "./run-file-ref.ts";

/** Props for {@link RunView}. */
export interface RunViewProps {
  readonly list: RunsList;
  readonly runId: string;
  /**
   * The id of a step of the run's workflow to open on, as the workflow page's **See what went in
   * and out ›** asks for. A step the run didn't reach opens the page at the top.
   */
  readonly step?: string;
  /**
   * How many times the tab was asked for a step (`TabLocation.asked`). A page that is open
   * already goes to the step again when this changes, also when it is the same step twice.
   */
  readonly asked?: number;
  /** Asks to trust an agent's instructions; absent on a served page or a phone, which can't ask. */
  readonly instructionTrust?: InstructionTrustHost;
  /** Checks the sandbox again, for the banner of a run it refused; absent where nothing can check. */
  readonly sandboxStartCheck?: SandboxStartCheck;
  /** Says a line to a screen reader, for the answer to a press in a banner; absent in tests that don't listen. */
  readonly announce?: (line: string) => void;
  /** Reads the run's new state when it changes (`announcer.announceState`); absent in tests that don't listen. */
  readonly announceState?: (key: string, text: string) => void;
  /** Starts a run, for Run again; absent where there is no engine, and the button isn't there. */
  readonly runStart?: RunStartHost;
  /** Whether the workspace keeps versions; without it, the Details' Ran on shows as before. */
  readonly versionHistory?: VersionHistoryHost;
  /** Saves a file the run saved, for **Save…** on the Items line; without it there is none. */
  readonly fileSave?: RunFileSaveHost;
  /** Opens Models, at an alias's tab when given one, for **Open Models** on a failed banner; without it the button isn't there. */
  readonly openModels?: (alias?: string) => void;
  /** Opens the workspace page at its Budget block, for **Change budget** on a budget banner; without it the button isn't there. */
  readonly openBudget?: () => void;
  /** Opens the Runs list, for a run that isn't there any more. */
  readonly goToRuns?: () => void;
  /** Opens the Inbox on what the run waits on, for Review in Inbox; without it the button isn't there. */
  readonly reviewInInbox?: () => void;
  /** Opens another run's page, for a child run; without it the button isn't there. */
  readonly openRun?: (runId: string) => void;
  /** Opens a file the run saved read-only in its own tab, for **Open** under Items; without it the button isn't there. */
  readonly openFile?: (name: string) => void;
  /** Opens a plugin's own page, for the plugin a step's connector didn't start for; without it the plugin's name isn't a link. */
  readonly openPlugin?: (pluginId: string) => void;
  /**
   * Opens Check this computer, for **Something wrong?** in the waiting line after 10 seconds;
   * without it the line leaves it out. Nothing passes it until the dialog lands (HAL-13411).
   */
  readonly checkThisComputer?: () => void;
  /** The clock for the start time and due times; tests pass a fixed one. */
  readonly now?: () => Date;
  /** What the page calls the engine when it isn't answering, for this window's host; the desktop app's by default. */
  readonly engine?: EngineWords;
}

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
