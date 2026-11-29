import { sandboxStartWords } from "@halonicjs/app";
import type { SandboxOutcome } from "@halonicjs/studio-feature-settings";
import type { ShellWslSetup } from "./sandbox-wsl-setup-shell.ts";

/**
 * Why the WSL setup failed, where the sandbox-start catalogue's words for the port's reason would
 * be wrong: those reasons are `other`, which says Halonic can't tell (Noah, HAL-16780). Each goes
 * after "The sandbox isn't set up: ".
 */
const setupCodeWords: Readonly<Record<string, string>> = {
  "distro-not-ours":
    "a WSL distribution called halonic is already on this computer, and Halonic didn't set it up, so Halonic leaves it alone. If you no longer need it or anything in it, remove it with wsl --unregister halonic, then try again.",
  "kernel-too-old": "WSL needs an update first. Run wsl --update in PowerShell, then try again.",
  "kernel-unreadable": "WSL needs an update first. Run wsl --update in PowerShell, then try again.",
};

/**
 * The setup's codes that name the step that failed, used only with the reason `other`: with any
 * other reason the catalogue's line already says what is missing. `distro-wont-start` also comes
 * with `distro-missing`, when the distro isn't registered at all, and then this line would be
 * wrong (HAL-21478). Try again can fix these, so they keep it.
 */
const otherStepWords: Readonly<Record<string, string>> = {
  "distro-wont-start": "Halonic's WSL distribution is on this computer but doesn't start.",
};

/**
 * Codes of a setup that broke rather than failed: it couldn't read or save its state, or refused
 * the shell's own flags (HAL-16770). Trying again would hit them again, so they get **Copy details**.
 */
const internalCodes: ReadonlySet<string> = new Set([
  "error",
  "bad-flags",
  "not-windows",
  "in-distro",
]);

/** The image of Halonic's distro isn't beside the app (until the installer ships it, HAL-16780). */
const IMAGE_MISSING =
  "this copy of Halonic is missing the files the sandbox is built from. Install the latest Halonic desktop app, then try again.";

/**
 * A sandbox part couldn't be downloaded before the setup (HAL-20593), offline among others. Trying
 * again resumes the download, so it gets **Try again**, never **Copy details**. It goes after
 * "The sandbox isn't set up: ".
 */
const DOWNLOAD_FAILED =
  "Halonic couldn't download it. Check your internet connection, then try again.";

/** The shell couldn't start the host beside the app (C525-7, HAL-15013). */
const HOST_DIDNT_START = "Windows couldn't start Halonic's sandbox helper.";

/** The setup ended without saying how: the line the host's own setup uses for that. */
const NO_ANSWER = "the host stopped before it said how it ended.";

/**
 * What a WSL setup that didn't work leaves for Settings › Agent sandbox, in the section's existing
 * outcomes: null when it is done or Windows must restart, as the check that follows says those.
 * A failure is worded from its reason code, the sandbox-start catalogue's sentence (`sandboxStartWords`),
 * so the section, the run page and the CLI agree. What the setup itself said goes only to the log,
 * or into **Copy details** for an internal error and for a failure that would otherwise read only
 * the catalogue's `other` line, so that line never stands without its cause (microcopy 22 F13,
 * HAL-21478).
 */
export function wslSetupOutcome(answer: ShellWslSetup): SandboxOutcome | null {
  switch (answer.outcome) {
    case "done":
    case "restart_needed":
      return null;
    case "cancelled":
      return { kind: "setup", how: "cancelled" };
    case "timed_out":
      return { kind: "setup", how: "timed-out", repairing: false };
    case "still_running":
      return { kind: "setup", how: "still-running", repairing: false };
    case "failed":
      return failedOutcome(answer);
    case "image_missing":
      return { kind: "setup", how: "failed", reason: IMAGE_MISSING };
    case "download_failed":
      console.error(`The sandbox's ${answer.part} didn't download`, answer.details);
      return { kind: "setup", how: "failed", reason: DOWNLOAD_FAILED };
    case "not_started":
      return { kind: "setup", how: "failed", reason: HOST_DIDNT_START, details: answer.details };
    case "unanswered":
      return {
        kind: "setup",
        how: "failed",
        reason: NO_ANSWER,
        details:
          answer.exitCode === undefined ? NO_ANSWER : `${NO_ANSWER} Exit code ${answer.exitCode}.`,
      };
  }
}

function failedOutcome(answer: Extract<ShellWslSetup, { outcome: "failed" }>): SandboxOutcome {
  const reason = failedReason(answer.reason, answer.code);
  if (answer.code !== undefined && internalCodes.has(answer.code)) {
    return { kind: "setup", how: "failed", reason, details: `${answer.code}: ${answer.details}` };
  }
  console.error("The WSL setup failed", answer.code ?? answer.reason, answer.details);
  // "Halonic can't tell what the sandbox is missing" alone leaves no cause: what the setup said is
  // the only clue, so it goes into Copy details rather than only the log (HAL-21478).
  if (reason !== sandboxStartWords("other").reason) return { kind: "setup", how: "failed", reason };
  const details = `${answer.code ?? answer.reason}: ${answer.details}`;
  return { kind: "setup", how: "failed", reason, details };
}

/** The setup's own words for its code where it has them, else the catalogue's for the reason. */
function failedReason(reason: string, code: string | undefined): string {
  return ownWords(reason, code) ?? sandboxStartWords(reason).reason;
}

function ownWords(reason: string, code: string | undefined): string | undefined {
  if (code === undefined) return undefined;
  if (Object.hasOwn(setupCodeWords, code)) return setupCodeWords[code];
  if (reason === "other" && Object.hasOwn(otherStepWords, code)) return otherStepWords[code];
  return undefined;
}
