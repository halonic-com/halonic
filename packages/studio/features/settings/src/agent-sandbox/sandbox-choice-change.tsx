import type { SandboxBackendId } from "@halonicjs/app";
import { Button, Callout } from "@halonicjs/studio-kit";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import type { SandboxChoiceHost } from "../sandbox-choice/sandbox-choice-host.ts";
import * as text from "../sandbox-choice/sandbox-choice-text.ts";
import {
  type SandboxChoiceView,
  sandboxChoiceView,
} from "../sandbox-choice/sandbox-choice-view.ts";
import { SandboxChoiceFlow } from "../sandbox-choice/ui/sandbox-choice-flow.tsx";
import { SandboxTitleId } from "../sandbox-choice/ui/sandbox-modal.tsx";

/** The props of {@link SandboxChoiceChange}. */
export interface SandboxChoiceChangeProps {
  readonly host: SandboxChoiceHost;
  /** The operating system, as Node's `process.platform` names it. */
  readonly platform: string;
  /** A pick was saved: the section checks the sandbox again. */
  readonly onChanged: () => void;
}

/**
 * **Change** in Settings › Agent sandbox (`settings.sandbox-choice-in-settings`): it opens the
 * sandbox choice, S1 Choose and S2 Other options, over the window, and saves what the person
 * picks through the host. The host's trust check decides which cards can be picked; this only
 * shows them. A save the host refuses closes the choice and says why under the button.
 */
export function SandboxChoiceChange({ host, platform, onChanged }: SandboxChoiceChangeProps) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<SandboxChoiceView | "checking" | "failed">("checking");
  const [failure, setFailure] = useState<string | null>(null);
  const openChoice = () => {
    setFailure(null);
    setView("checking");
    setOpen(true);
    host.choice().then(
      (choice) => setView(sandboxChoiceView(choice, platform)),
      (error: unknown) => {
        console.error("Asking the agent host for the sandbox choice", error);
        setView("failed");
      },
    );
  };
  const save = (backend: SandboxBackendId | "none") => {
    setOpen(false);
    host.save(backend).then(onChanged, (error: unknown) => {
      console.error("Saving the sandbox choice", error);
      setFailure(text.couldntChangeLine(error instanceof Error ? error.message : String(error)));
    });
  };
  return (
    <div className="flex max-w-90 flex-col items-start gap-2">
      <Button variant="ghost" size="sm" onClick={openChoice}>
        {text.CHANGE}
      </Button>
      {failure === null ? null : <Callout tone="warning">{failure}</Callout>}
      {open ? (
        <ChoiceLayer onClose={() => setOpen(false)}>
          <SandboxChoiceFlow
            view={view}
            platform={platform}
            onSetUp={save}
            onContinueWithout={() => save("none")}
            // Nothing tells Settings yet that the harness asks before a command without a sandbox
            // (O4), so S6 doesn't promise it.
            promise={false}
            onClose={() => setOpen(false)}
          />
        </ChoiceLayer>
      ) : null}
    </div>
  );
}

/**
 * The choice over the whole window, as on first start: a modal `<dialog>` with no box of its own
 * and no scrim, so the flow's card sits on its halo (`settings.sandbox-choice-flow`). Escape closes
 * it without a choice. The dialog takes its name from the title of the card on screen, so a screen
 * reader announces the same words as the heading it reads next.
 */
function ChoiceLayer({
  onClose,
  children,
}: {
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="m-0 h-full max-h-none w-full max-w-none bg-transparent p-0 open:flex backdrop:bg-transparent"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <SandboxTitleId.Provider value={titleId}>{children}</SandboxTitleId.Provider>
    </dialog>
  );
}
