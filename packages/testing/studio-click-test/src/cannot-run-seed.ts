import type { CardRef } from "./card-seed.ts";
import { type Call, idOf, stringField } from "./paperclip-api.ts";

/** The can't-run card's prompt, which titles its Inbox row. */
export const cannotRunPrompt = "Set the Acme social preview, twice over?";

/**
 * A stepper request of two blocks, each a stepper this Halonic ships (`github.upload-social-preview@1`,
 * on the invented `acme/app`). The Paperclip client reads it, as it checks each block against the
 * catalog, and serves the card as an action item; the Inbox opens only a request for one whole
 * stepper, so it shows the card Halonic can't run, with **Decline** (`inbox.agent-action-items`).
 */
export const twoStepperRequest = JSON.stringify({
  format: "halonic.stepper-request/1",
  title: "Set the Acme social preview",
  reason: "The launch post links the repository.",
  blocks: [1, 2].map(() => ({
    kind: "use",
    ref: "github.upload-social-preview@1",
    parameters: { owner: "acme", repo: "app" },
  })),
});

/**
 * The card's text under its prompt: 20 plain paragraphs, no links or code, so the card's body has
 * to scroll in the 800 × 600 window while it draws no control besides **Decline**.
 */
export const cannotRunDetails = Array.from(
  { length: 20 },
  (_, index) => `Acme launch note ${index + 1}: the social preview shows on every shared link.`,
).join("\n\n");

/** The document key a card pins its stepper request in (`paperclip-client.stepper-requests`). */
const stepperRequestKey = "stepper-request";

/**
 * Seeds, by the board on a task of its own, a confirmation card pinned to revision 1 of that
 * task's `stepper-request`, {@link twoStepperRequest} (HAL-21313). Only the Inbox gets a copy.
 */
export async function seedCannotRunCard(call: Call, companyId: string): Promise<CardRef> {
  const task = await call("POST", `/api/companies/${companyId}/issues`, {
    title: "Acme: the can't-run card",
  });
  const document = await call("PUT", `/api/issues/${idOf(task)}/documents/${stepperRequestKey}`, {
    title: "Stepper request",
    format: "markdown",
    body: twoStepperRequest,
  });
  const revisionId = stringField(document, "latestRevisionId");
  const card = await call("POST", `/api/issues/${idOf(task)}/interactions`, {
    kind: "request_confirmation",
    idempotencyKey: "click-test-cannot-run-inbox",
    payload: {
      version: 1,
      prompt: cannotRunPrompt,
      detailsMarkdown: cannotRunDetails,
      target: { type: "issue_document", key: stepperRequestKey, revisionId },
    },
  });
  return { issueId: idOf(task), id: idOf(card) };
}
