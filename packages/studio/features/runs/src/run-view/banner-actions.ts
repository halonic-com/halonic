import {
  type CalloutAction,
  COMMAND_COPIED,
  COMMAND_NOT_COPIED,
  type ToastStore,
} from "@halonicjs/studio-kit";
import { failureWords } from "../failure-words.ts";
import { runPageWords } from "../run-words.ts";
import { seeTheStepText } from "./blocked-sites.tsx";
import type { BannerAction, BannerFix } from "./run-page-model.ts";

/** The banner's button, when the page can do what it asks. */
export function bannerAction(
  action: BannerAction | undefined,
  reviewInInbox: (() => void) | undefined,
  openRun: ((runId: string) => void) | undefined,
): CalloutAction | undefined {
  if (action?.kind === "review-in-inbox" && reviewInInbox !== undefined) {
    return { label: runPageWords.reviewInInbox, onClick: reviewInInbox };
  }
  if (action?.kind === "open-run" && openRun !== undefined) {
    const { runId } = action;
    // Braces, so whatever `openRun` returns isn't taken for a promise the button waits on.
    return {
      label: action.label,
      onClick: () => {
        openRun(runId);
      },
    };
  }
  return undefined;
}

/** A fix's button, or nothing when the page can't do it: Models, Budget and another run can't be opened on every page, and a step only once it is marked failed. A page outside Studio opens through the host. */
export function fixAction(
  fix: BannerFix,
  writeClipboard: (text: string) => Promise<boolean>,
  toasts: ToastStore | null,
  open: {
    readonly openModels: ((alias?: string) => void) | undefined;
    readonly openBudget: (() => void) | undefined;
    readonly seeStep: (() => void) | undefined;
    readonly openRun: ((runId: string) => void) | undefined;
  },
  openExternal: (address: string) => Promise<void>,
): CalloutAction[] {
  if (fix.kind === "open-run") {
    const own = bannerAction(fix, undefined, open.openRun);
    return own === undefined ? [] : [own];
  }
  if (fix.kind === "open-external") {
    const { address } = fix;
    return [
      {
        label: fix.label,
        opens: fix.opens,
        onClick: () => {
          void openExternal(address);
        },
      },
    ];
  }
  if (fix.kind === "copy-command") {
    const { command } = fix;
    // Confirmed like the CommandBox; the promise keeps the button busy until the copy settles.
    const copy = async () => {
      const copied = await writeClipboard(command);
      toasts?.show({
        tone: copied ? "success" : "warning",
        title: copied ? COMMAND_COPIED : COMMAND_NOT_COPIED,
      });
    };
    return [{ label: failureWords.copyCommand, onClick: copy }];
  }
  if (fix.kind === "change-budget") {
    const openBudget = open.openBudget;
    return openBudget === undefined
      ? []
      : [{ label: runPageWords.changeBudget, onClick: () => openBudget() }];
  }
  if (fix.kind === "see-step") {
    const seeStep = open.seeStep;
    return seeStep === undefined ? [] : [{ label: seeTheStepText(), onClick: () => seeStep() }];
  }
  const openModels = open.openModels;
  if (openModels === undefined) {
    return [];
  }
  const alias = fix.alias;
  return [
    {
      label: fix.label ?? failureWords.openModels,
      onClick: () => {
        openModels(alias);
      },
    },
  ];
}
