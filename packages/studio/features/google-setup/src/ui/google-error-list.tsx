import type { AccountType, PersonalPublishing, StepId } from "@halonicjs/google-setup";
import { Button, CopyButton, Disclosure } from "@halonicjs/studio-kit";
import { type ErrorAction, errorRows, type FixSteps } from "./google-error-rows.ts";

/** Props for {@link GoogleErrorList}. */
export interface GoogleErrorListProps {
  readonly accountType: AccountType | null;
  /** How the personal app is published, so the Testing row has a fix to point to; `null` for Internal. */
  readonly publishing: PersonalPublishing | null;
  /** The connector's address, for the row that says which account to choose. */
  readonly email: string;
  /** The note for the admin, for the row about an admin block. */
  readonly adminNote: string;
  /** The numbers the fixes name and their buttons open. */
  readonly steps: FixSteps;
  readonly onOpenStep: (step: StepId) => void;
  /** Clears step 3's required tick, so step 3 asks for it again. */
  readonly onClearConsentTick: () => void;
}

/**
 * **Google showed an error instead?** (design 5.1), folded under the waiting state. When Google
 * stops on its own error page it never comes back to Halonic, so the step can't know. It lists the
 * errors a person can read on that page, each with its fix. Folded, so it doesn't look as if
 * something went wrong when it didn't.
 */
export function GoogleErrorList(props: GoogleErrorListProps) {
  const { accountType, email } = props;
  function run(action: Exclude<ErrorAction, { kind: "copy-note" }>) {
    switch (action.kind) {
      case "open-step":
        props.onOpenStep(action.step);
        return;
      case "reopen-consent":
        props.onClearConsentTick();
        props.onOpenStep("consent");
        return;
      default:
        action satisfies never;
    }
  }
  return (
    <Disclosure summary="Google showed an error instead?">
      <ul className="flex flex-col gap-3 p-4 text-body">
        {errorRows(accountType, email, props.publishing, props.steps).map((row) => (
          <li key={row.code} className="flex flex-col items-start gap-1">
            <strong className="text-body-strong">{row.code}</strong>
            <span>{row.fix}</span>
            {row.actions.length === 0 ? null : (
              <span className="flex flex-wrap gap-2">
                {row.actions.map((action) =>
                  action.kind === "copy-note" ? (
                    <CopyButton
                      key="copy-note"
                      text={props.adminNote}
                      label="Copy a note for your admin"
                    />
                  ) : (
                    <Button
                      key={action.label}
                      variant="ghost"
                      size="sm"
                      onClick={() => run(action)}
                    >
                      {action.label}
                    </Button>
                  ),
                )}
              </span>
            )}
          </li>
        ))}
      </ul>
    </Disclosure>
  );
}
