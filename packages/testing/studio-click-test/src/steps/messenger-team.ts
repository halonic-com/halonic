import type { Step, StepContext, StepOutcome } from "../runner.ts";
import { clickXPathWhenShown, foundWithin, placeNamed, xpathString } from "../screen.ts";
import { seedNames } from "../test-paperclip.ts";
import { screenText, words } from "../words.ts";
import { onWorkspaceWithoutSettings } from "./open-demo.ts";
import { openLibrary } from "./try-it.ts";
import { inWideWindow } from "./wide-window.ts";

/** What an agent's Team row may say it is doing; a source that can't tell says nothing. */
const statusWords = Object.values(words.messengerActivity).filter((word) => word !== "");

/** The seeded agent's row in the Team below the chats in the window's list column. */
const agentRow =
  `//*[@data-place-list='messenger']//ul[@aria-label=${xpathString(words.messengerTeam)}]` +
  `/li[contains(normalize-space(), ${xpathString(seedNames.agent)})]`;

/** The parts of Messenger's list column the step reads. */
export const messengerTeamParts = {
  agentRow,
  /** The same row, saying what the agent is doing. */
  agentStatus: `${agentRow}[.//span[${statusWords.map((word) => `normalize-space()=${xpathString(word)}`).join(" or ")}]]`,
  /** The sidebar's Team group heading, which Messenger's list takes over. */
  teamGroup: `//section[h2[normalize-space()=${xpathString(words.messengerTeam)}]]`,
} as const;

/** How long the rail may take to show Messenger, and its list to read the chats. */
const showWaitMs = 30_000;

/**
 * The step for the Team in Messenger's list (HAL-21416): in a 1280 × 800 window it clicks
 * Messenger on the rail and reads the seeded agent's row under "Team" in the window's list
 * column, with what the agent is doing, and that no sidebar shows the Team group
 * (`messenger.team-list`). It opens Library again at its end, for the steps that look for the
 * places. It runs with the Messenger's steps, before Disconnect: the Team lists the connected
 * Paperclip's agents, so after it there is none to show (HAL-22081).
 */
export const messengerTeam: Step = {
  id: "messenger-team",
  title: "Messenger's list shows the Team, each agent with what it is doing",
  requirements: ["messenger.team-list"],
  needs: ["messenger-send"],
  run: (context) => inWideWindow(context, () => readsTeam(context)),
};

async function readsTeam(context: StepContext): Promise<StepOutcome> {
  const workspace = await onWorkspaceWithoutSettings(context);
  if (!workspace.passed) return workspace;
  if (!(await clickXPathWhenShown(context, placeNamed(screenText.messenger.text), showWaitMs))) {
    return { passed: false, code: "NO_MESSENGER_IN_RAIL", note: "Messenger isn't on the rail." };
  }
  const outcome = await readTeamRow(context);
  await openLibrary(context);
  return outcome;
}

/** Reads the seeded agent's Team row and its status, and that no Team group heading shows. */
async function readTeamRow(context: StepContext): Promise<StepOutcome> {
  const { agentRow, agentStatus, teamGroup } = messengerTeamParts;
  if (!(await foundWithin(context, agentRow, showWaitMs))) {
    const note = `The window's list column shows no "${words.messengerTeam}" row for ${seedNames.agent}.`;
    return { passed: false, code: "NO_TEAM_ROW", note };
  }
  if ((await context.driver.count(agentStatus)) !== 1) {
    const note = `${seedNames.agent}'s Team row doesn't say what it is doing (${statusWords.join(", ")}).`;
    return { passed: false, code: "NO_STATUS", note };
  }
  if ((await context.driver.count(teamGroup)) === 0) return { passed: true };
  const note = `The window still shows the sidebar's "${words.messengerTeam}" group.`;
  return { passed: false, code: "TEAM_GROUP_SHOWN", note };
}
