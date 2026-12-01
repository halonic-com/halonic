import type { Step, StepContext, StepOutcome } from "../runner.ts";
import type { SandboxPart } from "../sandbox-parts.ts";
import { clickWhenShown, lastWords, waitForText } from "../screen.ts";
import { sandboxChipText, settingsText } from "../words.ts";
import { failure, openSection } from "./settings-display.ts";
import { sandboxChip } from "./settings-host.ts";

/** The download, then the shell's five-minute limit for the setup, then the check after it. */
const setupWaitMs = 12 * 60_000;
const restartReason =
  "WSL 2 needs Windows restarted on this runner, and a hosted runner can't restart within its job.";

/**
 * Settings › Agent sandbox's Set up the sandbox on a runner with WSL turned on and no part beside
 * the app, so the setup downloads its parts from the pre-release the pins name (HAL-20595) and ends
 * Ready. Its note names the bytes downloaded. Agents may run in the sandbox once it's ready, so it
 * comes late, before the Library's waiting connector, whose agent host runs in WSL (HAL-22236).
 */
export const sandboxWslSetup: Step = {
  id: "sandbox-wsl-setup",
  title: "Settings › Agent sandbox sets up WSL from the parts the pre-release holds",
  requirements: ["settings.agent-sandbox-setup-download", "settings.agent-sandbox-state"],
  run: async (context) => {
    const opened = await openSection(context, settingsText.agentSandbox.text);
    if (!opened.passed) return opened;
    const chip = await sandboxChip(context);
    const notOffered = whyNoSetUp(chip.value, chip.text);
    if (notOffered !== undefined) return notOffered;
    const parts = await context.sandboxParts();
    const unfit = partsUnfit(parts);
    if (unfit !== undefined) return unfit;
    const { sandboxSetUp } = settingsText;
    if (!(await clickWhenShown(context, sandboxSetUp.text, 10_000)))
      return failure("NO_SET_UP", chip.text, `No ${sandboxSetUp.text} button.`);
    return setupEnding(context, parts, chip.text);
  },
};

/** Why the step doesn't press Set up: the chip isn't Needs setting up. */
function whyNoSetUp(chip: string | undefined, text: string): StepOutcome | undefined {
  switch (chip) {
    case sandboxChipText.needsSetUp:
      return undefined;
    case sandboxChipText.notAvailable:
      return skipped("this runner can't run Halonic's WSL 2 sandbox.", text);
    case sandboxChipText.restartNeeded:
      return skipped(restartReason, text);
    case sandboxChipText.ready:
      return failure("SANDBOX_ALREADY_SET_UP", text, "Ready before the setup: nothing downloaded.");
    case sandboxChipText.needsRepair:
      return failure("SANDBOX_NEEDS_REPAIR", text);
    case undefined:
      return failure("NO_SANDBOX_STATE", text);
    default:
      return failure(chip, text);
  }
}

/** A part beside the app, or no pin for the image, means the setup wouldn't download it. */
function partsUnfit(parts: readonly SandboxPart[]): StepOutcome | undefined {
  const beside = parts.filter((part) => part.beside).map((part) => part.name);
  if (beside.length > 0) {
    const said = `${beside.join(" and ")} beside the app: the setup would take that, not a download.`;
    return failure("PARTS_BESIDE_APP", "", said);
  }
  if (parts.find((part) => part.name === "halonic-wsl")?.pin === undefined)
    return failure("NO_PART_PIN", "", "No halonic-wsl.json beside the app: nothing to download.");
  return undefined;
}

/**
 * Waits for the setup to end Ready, fail, or ask for a restart. `before` is the screen before the
 * press: the sandbox choice's row above the chip says Needs setting up too while no choice is
 * saved, and the setup saves none, so only the section's own Needs setting up has to go.
 */
async function setupEnding(
  context: StepContext,
  parts: readonly SandboxPart[],
  before: string,
): Promise<StepOutcome> {
  const { sandboxDownloading, sandboxSettingUp, sandboxChecking } = settingsText;
  const needsSetUpBefore = countOf(before, sandboxChipText.needsSetUp);
  let downloadShown = false;
  const ending = await waitForText(context, setupWaitMs, (text) => {
    if (text.includes(sandboxDownloading.text)) downloadShown = true;
    if (text.includes(settingsText.sandboxNotSetUp.text)) return "SETUP_FAILED";
    if (text.includes(settingsText.sandboxCheckFailed.text)) return "SETUP_CHECK_FAILED";
    // Until the busy chip shows, the chip before it does; Ready counts only once both are gone.
    const busy = [sandboxSettingUp.text, sandboxChecking.text];
    if (busy.some((words) => text.includes(words))) return undefined;
    if (countOf(text, sandboxChipText.needsSetUp) >= needsSetUpBefore) return undefined;
    if (text.includes(sandboxChipText.restartNeeded)) return "RESTART_NEEDED";
    return text.includes(sandboxChipText.ready) ? "READY" : undefined;
  });
  if (ending.value === "READY") return { passed: true, note: downloadNote(parts, downloadShown) };
  if (ending.value === "RESTART_NEEDED") return skipped(restartReason, ending.text);
  const minutes = setupWaitMs / 60_000;
  const said = ending.value === undefined ? `Not Ready within ${minutes} minutes.` : "";
  return failure(ending.value ?? "SETUP_TIMED_OUT", ending.text, said);
}

/** The bytes the setup downloaded: each pinned part that wasn't kept in the profile already. */
function downloadNote(parts: readonly SandboxPart[], downloadShown: boolean): string {
  const downloaded = parts.flatMap((part) =>
    part.pin === undefined || part.kept ? [] : [{ name: part.name, ...part.pin }],
  );
  const [first] = downloaded;
  if (first === undefined)
    return "Set up from the run's own parts in the profile's parts folder: nothing downloaded.";
  const total = downloaded.reduce((sum, part) => sum + part.size, 0);
  const each = downloaded.map((part) => `${part.name} ${bytes(part.size)}`).join(", ");
  const unseen = downloadShown ? "" : " The download went by between two reads of the screen.";
  const release = first.url.slice(0, first.url.lastIndexOf("/"));
  return `Downloaded ${bytes(total)} from ${release}: ${each}.${unseen}`;
}

function countOf(text: string, words: string): number {
  return text.split(words).length - 1;
}

function bytes(size: number): string {
  return `${size.toLocaleString("en-US")} bytes`;
}

function skipped(reason: string, text: string): StepOutcome {
  return { passed: true, skipped: true, note: `Skipped: ${reason} Screen: ${lastWords(text)}` };
}
