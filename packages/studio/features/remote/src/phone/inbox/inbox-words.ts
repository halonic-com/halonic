/**
 * The words of the phone's Inbox (Sofia's flow B; Noah's HAL-17514 `wording`, rows p02a and
 * p03a–p03f; p03g is `waitForComputerToAnswer`). The risky line is the built
 * `ANSWER_RISKY_ON_COMPUTER`; what became of a sent answer is `sendOutcomeLine`'s.
 */

/** "14:02": the phone's own clock for `iso`, hours and minutes. */
export function timeOf(iso: string): string {
  const at = new Date(iso);
  const twoDigits = (value: number) => String(value).padStart(2, "0");
  return `${twoDigits(at.getHours())}:${twoDigits(at.getMinutes())}`;
}

const labelList = new Intl.ListFormat("en-GB", { type: "conjunction" });

export const inboxWords = {
  tab: "Inbox",
  needsYou: "Needs you",
  waiting: (count: number) => `${count} waiting`,
  /** The project chips, as the desktop Inbox's project line says them. */
  projects: "Project",
  allProjects: "All",
  noProject: "No project",
  /** The card's back button: the phone's back label names where it goes. */
  back: "Inbox",
  reply: "Reply",
  /**
   * Why Send is off while the reply box is empty; said and shown in its tooltip, not drawn.
   * HAL-22348.
   */
  typeReplyFirst: "Type a reply first.",
  /**
   * Under the options when some that need a note were left out, as the Messenger's chat says it
   * (`remote.phone-inbox-option-note`): "Request changes needs a note: choose it on Work laptop."
   */
  needsNoteOnComputer: (labels: readonly string[], computer: string) =>
    labels.length === 1
      ? `${labelList.format(labels)} needs a note: choose it on ${computer}.`
      : `${labelList.format(labels)} need a note: choose them on ${computer}.`,
  next: "Next",
  youChose: (answer: string, iso: string) => `You chose: ${answer} · ${timeOf(iso)}`,
  /** By the person, so on the computer; else by whoever answered in Paperclip, the Inbox's only source. */
  answeredOn: (computer: string, iso: string) => `Answered on ${computer} at ${timeOf(iso)}`,
  answeredBy: (name: string, iso: string) => `Answered in Paperclip by ${name} at ${timeOf(iso)}`,
  emptyTitle: "Nothing is waiting for you",
  emptyText: "Questions and approvals from your agents show up here.",
  loading: "Loading the Inbox",
  noScreenLock: "Set a screen lock on this phone to answer from it. Reading still works.",
  openSettings: "Open settings",
  gone: "This card is gone from Paperclip.",
  /** The gone card's button, as its row says: "This card is gone from Paperclip. · Back". */
  backFromGone: "Back",
} as const;
