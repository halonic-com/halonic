import { Button } from "@halonicjs/studio-kit";
import {
  copyDetailsWords,
  detailsOf,
  type PlaceViewProps,
  useCopyDetails,
} from "@halonicjs/studio-shell";
import { createContext, type ReactNode, useContext, useState } from "react";
import type { ApprovalKey } from "../approval-key.ts";
import { ApprovalKeyService } from "../service-keys.ts";

// A context, not a prop: the agents' cards sit several components below the page, and only the
// failure line of an approve the shell couldn't confirm reads it.
const ApprovalKeyContext = createContext<ApprovalKey | undefined>(undefined);

/** Gives the cards below the window's {@link ApprovalKeyService}, when the app provides it. */
export function ApprovalKeyProvider({
  services,
  children,
}: {
  readonly services: PlaceViewProps["context"]["services"];
  readonly children: ReactNode;
}) {
  return (
    <ApprovalKeyContext.Provider value={services.find(ApprovalKeyService)}>
      {children}
    </ApprovalKeyContext.Provider>
  );
}

/** This computer's approval key, or `undefined` where the app doesn't provide it. */
export function useApprovalKey(): ApprovalKey | undefined {
  return useContext(ApprovalKeyContext);
}

/** Said when **Show folder** found neither the key file nor its folder: nothing is left to delete. */
export const keyGoneText = "The key file is already gone, so quit Halonic and open it again.";

/**
 * Said when the file manager couldn't show the folder. The OS's own reason is never the reason on
 * its own (microcopy 1.4, 1.6 E3), so it goes only to **Copy details** (HAL-22838).
 */
export const notShownText = "Couldn't show the folder: your file manager didn't open it.";

/** Why **Show folder** showed nothing: the key file is gone, or the file manager refused, with its error. */
type ShowFolderProblem =
  | { readonly kind: "gone" }
  | { readonly kind: "not-shown"; readonly error: unknown };

/**
 * **Show folder** on the line for another computer's key: shows the agent host's key file in the
 * file manager. When that fails, or there's nothing to show, it says so beside the button; a
 * failure has **Copy details** with the file manager's own reason.
 */
export function ShowKeyFolderButton({ show }: { readonly show: () => Promise<boolean> }) {
  const [problem, setProblem] = useState<ShowFolderProblem | null>(null);
  const showFolder = async () => {
    setProblem(null);
    try {
      if (!(await show())) setProblem({ kind: "gone" });
    } catch (error) {
      setProblem({ kind: "not-shown", error });
    }
  };
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => void showFolder()}>
        Show folder
      </Button>
      {problem === null ? null : <ShowFolderProblemLine problem={problem} />}
    </>
  );
}

/** The one line under **Show folder** saying why it showed nothing, with **Copy details** on a failure. */
function ShowFolderProblemLine({ problem }: { readonly problem: ShowFolderProblem }) {
  const copyDetails = useCopyDetails();
  if (problem.kind === "gone") return <span className="basis-full">{keyGoneText}</span>;
  return (
    <span className="flex basis-full flex-wrap items-center gap-x-3">
      <span>{notShownText}</span>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => void copyDetails(detailsOf(notShownText, problem.error))}
      >
        {copyDetailsWords.label}
      </Button>
    </span>
  );
}
