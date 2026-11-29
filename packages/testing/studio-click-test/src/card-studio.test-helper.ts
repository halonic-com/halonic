import {
  checkboxCard,
  promptOn,
  type SeedFixture,
  type Surface,
  surfaces,
  wrappingOption,
} from "./card-fixtures.ts";
import { cardHolding, detailsOf, inboxRowOf } from "./card-step.ts";
import { button, type FakeStudio, fakeStudio, shellDialogKey } from "./fake-studio.test-helper.ts";
import { messengerWindowLabel } from "./main-window.ts";
import { rowsContaining } from "./screen.ts";
import { checkboxWordsParts } from "./steps/checkbox-words.ts";
import { seedNames } from "./test-paperclip.ts";
import { buttonLabels, screenText } from "./words.ts";

/**
 * What one button of a copy does on the fake Paperclip: the status and result it leaves. With
 * `confirms`, the button opens the shell's "Approve this?" instead, and only its Approve leaves
 * them, as a risky approve does in the app (HAL-20441).
 */
export type Answers = Record<
  string,
  { status: string; result?: unknown; shows?: string; confirms?: boolean }
>;

/** The key of the shell's "Approve this?" Approve in `FakeStudio.shellDialogs`. */
export const shellApprove = shellDialogKey(
  buttonLabels.riskyApproveTitle.text,
  buttonLabels.riskyApproveButton.text,
);

/** How the fake draws the checkbox card's wrapping option; a desktop's, on its first line, by default. */
export interface DrawnCheckbox {
  /** The label's height: two 20px lines by default. */
  readonly labelHeight?: number;
  /** How far the 16px box's top is under the label's top: 2px by default, as the kit sets it. */
  readonly boxTop?: number;
  /** Whether the option is there at all. */
  readonly shown?: boolean;
}

/**
 * Draws the checkbox card's wrapping option on `surface`: a 600px label at the kit's 20px lines
 * without padding, and its box. The steps read it before they tick anything.
 */
export function drawWrappingOption(
  studio: FakeStudio,
  surface: Surface,
  { labelHeight = 40, boxTop = 2, shown = true }: DrawnCheckbox = {},
): void {
  const card = cardHolding(surface, promptOn(checkboxCard, surface));
  const { label, box } = checkboxWordsParts(card, wrappingOption);
  studio.elements.set(box, shown ? 1 : 0);
  studio.rects.set(label, { x: 100, y: 300, width: 600, height: labelHeight });
  studio.rects.set(box, { x: 100, y: 300 + boxTop, width: 16, height: 16 });
  studio.styles.set(`${label} line-height`, "20px");
  studio.styles.set(`${label} padding-top`, "0px");
  studio.styles.set(`${label} padding-bottom`, "0px");
}

/**
 * A connected Studio whose Inbox lists the Inbox copy of `fixture` and whose Messenger chat shows
 * its Messenger copy; each copy's buttons answer it on the fake Paperclip as `inbox` and
 * `messenger` say. `chatText` is added to the chat, such as the line a card says under it. With
 * `leftOpen`, the Inbox opens on an answered card that hides the list until Back to Inbox. The
 * checkbox card's wrapping option is drawn as the kit draws it; `drawWrappingOption` redraws it.
 * A row that doesn't show the prompt (`inboxRowOf`), such as an approval's type, is one of two, and
 * the first `otherRows` rows tried open another title. Each copy shows the fixture's details
 * (`detailsOf`), unless `withoutDetails`, after the lines Paperclip itself gives the kind.
 */
export function cardStudio(
  fixture: SeedFixture,
  inbox: Answers,
  messenger: Answers,
  { chatText = "", leftOpen = false, otherRows = 0, withoutDetails = false } = {},
) {
  const studio = Object.assign(fakeStudio("Acme"), { rowOpens: 0 });
  if (fixture === checkboxCard) for (const surface of surfaces) drawWrappingOption(studio, surface);
  const inboxPrompt = promptOn(fixture, "Inbox");
  const details = `${paperclipLines(fixture)} ${withoutDetails ? "" : detailsOf(fixture).join(" ")}`;
  const main = () => studio.windows.get("main") ?? { text: "", buttons: new Map() };
  const answer = (copy: string, window: () => { text: string }, answers: Answers) => {
    for (const [label, { status, result = {}, shows = "", confirms }] of Object.entries(answers)) {
      const answered = () => studio.cards?.set(`${copy}-${fixture.key}`, { status, result });
      button(studio, copy === "inbox" ? "main" : messengerWindowLabel, label, () => {
        if (confirms === true) studio.shellDialogs.set(shellApprove, answered);
        else answered();
        window().text += ` ${shows}`;
      });
    }
  };
  const bundled = bundledByAgent.has(fixture.record);
  const row = bundled ? seedNames.agent : rowOf(fixture);
  let othersLeft = otherRows;
  const showList = () => {
    main().text = `Needs you ${bundled ? `2 cards from ${row}` : row}`;
    if (bundled) studio.elements.set(rowsContaining(row), 1);
    else if (inboxRowOf(fixture) !== undefined) studio.elements.set(rowsContaining(row), 2);
    button(studio, "main", row, () => {
      if (othersLeft > 0) {
        othersLeft -= 1;
        studio.rowOpens += 1;
        main().text = `${row} Another title`;
        button(studio, "main", screenText.backToInbox.text, showList);
        return;
      }
      studio.rowOpens += 1;
      main().text = `${inboxPrompt} ${details} ${buttonLabels.accept.text}`;
      answer("inbox", main, inbox);
    });
  };
  button(studio, "main", screenText.places.text, () => {
    button(studio, "main", screenText.inbox.text, () => {
      if (!leftOpen) return showList();
      main().text = "Acme: the plan card Answered at 13:50: Reject.";
      button(studio, "main", screenText.backToInbox.text, showList);
    });
  });
  Object.assign(studio.context, {
    openShortcut: async (name: string) => {
      studio.shortcuts.push(name);
      const text = `${seedNames.agent} ${promptOn(fixture, "Messenger")} ${details} ${chatText}`;
      const chat = { text, buttons: new Map<string, () => void>() };
      // The fake names a window by its label, and the shortcut opens Messenger's.
      studio.windows.set(messengerWindowLabel, chat);
      button(studio, messengerWindowLabel, seedNames.agent);
      answer("messenger", () => chat, messenger);
    },
  });
  return studio;
}

/**
 * The kinds the app's Inbox bundles into one row per asking agent, "2 cards from Acme Clicky",
 * because Paperclip keeps them on no task or on the agent's chat, which the Inbox's task list
 * leaves out (runs 46154356446 and 46207616901). Written out here rather than taken from the step,
 * so the fake shows the rows the app does whatever the step looks for.
 */
const bundledByAgent: ReadonlySet<SeedFixture["record"]> = new Set([
  "decision",
  "tool",
  "secret-proposal",
]);

/** What a lone Inbox copy's row holds: what `inboxRowOf` looks for, such as an approval's type. */
function rowOf(fixture: SeedFixture): string {
  return inboxRowOf(fixture) ?? promptOn(fixture, "Inbox");
}

/** The status the fake Paperclip has for the copy `id`, such as `inbox-yes-no`. */
export function statusOf(studio: FakeStudio, id: string): string | undefined {
  return studio.cards?.get(id)?.status;
}

/**
 * The lines Paperclip 2026.1117.0 itself gives a copy, which the app shows whatever Halonic adds:
 * an "ask first" call's prompt and details name the tool and hold its arguments.
 */
function paperclipLines(fixture: SeedFixture): string {
  if (fixture.record !== "tool") return "";
  return "Approve Remote fixture echo? Tool: mcp-remote-fixture:echo Arguments reviewed for execution:";
}
