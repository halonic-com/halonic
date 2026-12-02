import { Button } from "@halonicjs/studio-kit";
import type { PlaceViewProps } from "@halonicjs/studio-shell";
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
export const keyGoneText = "The key file is already gone, so close Studio and open it again.";

/**
 * **Show folder** on the line for another computer's key: shows the agent host's key file in the
 * file manager. When that fails, or there's nothing to show, it says so beside the button.
 */
export function ShowKeyFolderButton({ show }: { readonly show: () => Promise<boolean> }) {
  const [problem, setProblem] = useState<string | null>(null);
  const showFolder = async () => {
    setProblem(null);
    try {
      if (!(await show())) setProblem(keyGoneText);
    } catch (error) {
      setProblem(`Couldn't show the folder: ${withFullStop(reasonOf(error))}`);
    }
  };
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => void showFolder()}>
        Show folder
      </Button>
      {problem === null ? null : <span className="basis-full">{problem}</span>}
    </>
  );
}

/** The shell refuses with its reason as text; anything else carries it as its message. */
function reasonOf(error: unknown): string {
  if (typeof error === "string") return error;
  return error instanceof Error ? error.message : String(error);
}

/** OS reasons sometimes end in a full stop already; the line ends in exactly one. */
function withFullStop(reason: string): string {
  return reason.endsWith(".") ? reason : `${reason}.`;
}
