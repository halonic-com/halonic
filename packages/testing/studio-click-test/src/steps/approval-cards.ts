import {
  type ApprovalFixture,
  decisionCard,
  hireCard,
  promptOn,
  strategyCard,
} from "../card-fixtures.ts";
import { type AnswerClicks, answeredAs, cardStep, openRowShowing } from "../card-step.ts";
import { buttonNamed, clickWhenShown, lastWords } from "../screen.ts";
import { buttonLabels, screenText } from "../words.ts";
import { press, pressLeavingNoteToInbox, pressWithNote } from "./card-kinds.ts";
import { confirmApproveInShell } from "./shell-confirm.ts";

/** The note the strategy approval's Request changes is sent with, which Paperclip must keep. */
export const changesNote = "Click test: aim for 3,000 readers first.";

const approvalRequirements = [
  "inbox.agent-inbox-items",
  "messenger.inline-cards",
  "paperclip-client.approval-fields",
];

/**
 * Clicks as `clicks` does, then says yes in the shell's own "Approve this?": an approval is risky,
 * so its Approve reaches Paperclip only after that (HAL-20441). Run 46162166088 left both
 * approvals' Approve copies pending without it.
 */
function confirmedInShell(clicks: AnswerClicks): AnswerClicks {
  return async (context, card) => {
    const clicked = await clicks(context, card);
    if (!clicked.passed) return clicked;
    return confirmApproveInShell(context);
  };
}

/**
 * A hire approval: Approve in the Inbox, confirmed in the shell, and Reject in a chat, which leaves
 * Request changes and its note to the Inbox.
 */
export const cardHire = cardStep({
  id: "card-hire",
  title: "Cards: a hire approval is approved in the Inbox and rejected in the Messenger",
  requirements: [
    ...approvalRequirements,
    "messenger.option-note",
    "studio.src-tauri.risky-answer-confirm",
  ],
  fixture: hireCard,
  clicks: {
    Inbox: confirmedInShell(press(buttonLabels.approve.text)),
    Messenger: pressLeavingNoteToInbox(buttonLabels.reject.text, buttonLabels.requestChanges.text),
  },
  answered: { Inbox: answeredAs("approved"), Messenger: answeredAs("rejected") },
});

/** The buttons an approval's card offers until it's answered. */
const approvalButtons = [
  buttonLabels.approve.text,
  buttonLabels.reject.text,
  buttonLabels.requestChanges.text,
];

/**
 * Once Paperclip has the copy sent back, the Inbox must still list it, answered and with no
 * buttons (`paperclip-client.approval-fields`): the step goes back to the list, opens the copy's
 * row again, and fails as `LEFT_INBOX` when none shows it, or `BUTTONS_AFTER_ANSWER` when its card
 * still offers an answer.
 */
export function staysInInbox(fixture: ApprovalFixture): AnswerClicks {
  return async (context, card) => {
    await clickWhenShown(context, screenText.backToInbox.text, 2_000);
    const prompt = promptOn(fixture, "Inbox");
    if (!(await openRowShowing(context, fixture.inboxRow, prompt))) {
      const text = await context.driver.pageText().catch(() => "");
      return { passed: false, code: "LEFT_INBOX", note: lastWords(text) };
    }
    for (const label of approvalButtons) {
      if ((await context.driver.count(`${card}${buttonNamed(label)}`)) > 0) {
        const note = `The sent-back card still offers ${label}.`;
        return { passed: false, code: "BUTTONS_AFTER_ANSWER", note };
      }
    }
    return { passed: true };
  };
}

/**
 * A strategy approval: Request changes in the Inbox opens its note field and sends the note, which
 * sends the approval back to the agent, and the Inbox still lists it; Approve in a chat, confirmed
 * in the shell.
 */
export const cardStrategy = cardStep({
  id: "card-strategy",
  title: "Cards: a strategy approval goes back with a note from the Inbox, and a chat approves it",
  requirements: [
    ...approvalRequirements,
    "inbox.option-note",
    "messenger.option-note",
    "studio.src-tauri.risky-answer-confirm",
  ],
  fixture: strategyCard,
  clicks: {
    Inbox: pressWithNote(buttonLabels.requestChanges.text, {
      field: screenText.whatShouldChange.text,
      text: changesNote,
      missing: "NO_NOTE_FIELD",
    }),
    Messenger: confirmedInShell(
      pressLeavingNoteToInbox(buttonLabels.approve.text, buttonLabels.requestChanges.text),
    ),
  },
  answered: {
    Inbox: answeredAs("revision_requested", { decisionNote: changesNote }),
    Messenger: answeredAs("approved"),
  },
  afterAnswer: { Inbox: staysInInbox(strategyCard) },
});

/** A standalone decision: one button per option, Blue in the Inbox and Green in a chat. */
export const cardDecision = cardStep({
  id: "card-decision",
  title: "Cards: a decision is answered with an option's button in the Inbox and the Messenger",
  requirements: ["inbox.agent-inbox-items", "messenger.inline-cards", "paperclip-client.decisions"],
  fixture: decisionCard,
  clicks: { Inbox: press("Blue"), Messenger: press("Green") },
  answered: {
    Inbox: answeredAs("decided", { chosenOptionId: "blue" }),
    Messenger: answeredAs("decided", { chosenOptionId: "green" }),
  },
});
