import type { AccountType, PersonalPublishing, StepId } from "@halonicjs/google-setup";

/** What a row's button does: open a step, open step 3 after clearing its required tick, or copy the note for the admin. */
export type ErrorAction =
  | { readonly kind: "open-step"; readonly step: StepId; readonly label: string }
  | { readonly kind: "reopen-consent"; readonly label: string }
  | { readonly kind: "copy-note" };

/** One error a person can meet on Google's own page: what the page says, and the fix. */
export interface ErrorRow {
  /** What Google's page shows, as the person reads it there. */
  readonly code: string;
  readonly fix: string;
  readonly actions: readonly ErrorAction[];
}

/** The numbers the progress shows for the client and credentials steps: one less in *Testing*, which has no step 4. */
export interface FixSteps {
  readonly client: number;
  readonly credentials: number;
}

/**
 * The errors Google shows in the browser instead of coming back to Halonic (design 5.1). For these
 * Studio can't tell what happened, so it lists them next to the waiting state, matched on the code
 * the person can read on Google's page. The two rows that only a Workspace account can meet are
 * left out for a personal account (UX checklist U11), and the Testing row for an Internal app,
 * whose step 3 has no tick to go back to.
 */
export function errorRows(
  accountType: AccountType | null,
  email: string,
  publishing: PersonalPublishing | null,
  steps: FixSteps,
): ErrorRow[] {
  const rows: ErrorRow[] = [
    {
      code: "Error 401: invalid_client",
      fix: `The client ID isn't right. Copy it again from your client's page into step ${steps.credentials}, then sign in again.`,
      actions: [
        { kind: "open-step", step: "credentials", label: `Open step ${steps.credentials}` },
      ],
    },
    {
      code: "Error 400: redirect_uri_mismatch",
      fix: `Your client is the wrong type. Create a new one with Application type Desktop app (step ${steps.client}) and paste its ID and secret.`,
      // The client step already holds the ID and secret fields, so one button is enough.
      actions: [{ kind: "open-step", step: "client", label: `Open step ${steps.client}` }],
    },
  ];
  // An Internal app has no Testing status and no Publish action, so step 3 has no tick for it.
  if (publishing !== null) {
    rows.push({
      code: "Error 403: access_denied",
      fix:
        publishing === "testing"
          ? `Google only lets in the test users of your app. Add ${email} under Test users on the Audience page (step 3c). If you chose another account in Google, sign in again and choose ${email}.`
          : "Your app is still in Testing. Publish it on the Audience page (step 3d).",
      actions: [{ kind: "reopen-consent", label: "Open step 3" }],
    });
  }
  if (accountType !== "workspace") return rows;
  return [
    ...rows,
    {
      code: "Error 403: org_internal",
      fix: `This app only accepts accounts in your organisation. Choose ${email} when Google asks.`,
      actions: [],
    },
    {
      code: "admin_policy_enforced",
      fix: "Your organisation's admin hasn't allowed this app yet. This is set by your admin, not by Halonic.",
      actions: [{ kind: "copy-note" }],
    },
  ];
}
