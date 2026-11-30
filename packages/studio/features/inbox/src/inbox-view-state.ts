import type { Inbox } from "./inbox.ts";
import { type InboxItem, setupKey } from "./inbox-items.ts";
import { ShownRuns } from "./needs-you-news.ts";
import type { SetupFocus } from "./setup-source.ts";
import { ShownItem } from "./shown-item.ts";

/**
 * What the Inbox's pages show and were asked to show, apart from the {@link Inbox}'s items and
 * answers (HAL-21571): the item the page shows, the runs other pages show, an ask to open an item
 * or the request form, and a note set aside. None of it is saved, and another renderer brings its
 * own. One per open workspace, as `InboxViewStateService`.
 *
 * Each `take*` empties its slot, so a second call gives nothing until the next ask.
 *
 * @example
 * view.requestOpen(item.key);
 * openPlace("inbox"); // the page takes the ask with `view.takeOpenRequest()`
 */
export class InboxViewState {
  /** The runs other pages show and announce, so the Inbox's "Waiting for you" leaves them out. */
  readonly shownRuns = new ShownRuns();
  /** The item the page shows, for its window to keep (`inbox.window-item`). */
  readonly shownItem = new ShownItem();
  readonly #inbox: Inbox;
  readonly #listeners = new Set<() => void>();
  #toOpen: string | undefined;
  #toFocus: SetupFocus | undefined;
  #newRequestAsked = false;
  #newRequestText: string | undefined;
  /** Notes set aside by item key while their writer goes elsewhere. They are in memory only. */
  readonly #setAside = new Map<string, string>();

  constructor(inbox: Inbox) {
    this.#inbox = inbox;
  }

  /**
   * Asks the Inbox page to open the item with this key, as Home's Needs you does before it opens
   * the Inbox. The page takes the request when it shows, or at once if it's showing.
   */
  requestOpen(key: string, focus?: SetupFocus): void {
    this.#toOpen = key;
    this.#toFocus = focus;
    this.#tell();
  }

  /**
   * Asks the Inbox page to open an account's setup item, at its current step. The connector page,
   * the library's connector chip, the run banner and the routine chip call it, then open the Inbox
   * place, as Home's Needs you does with {@link requestOpen}.
   *
   * @example
   * view.openSetup("google", accountRef);
   * openPlace("inbox");
   *
   * @param focus What to reach in the item, such as `"secret"` for its secret field.
   */
  openSetup(provider: string, account: string, focus?: SetupFocus): void {
    this.requestOpen(setupKey(provider, account), focus);
  }

  /** The item the page was asked to open, once: the request is cleared as it's taken. */
  takeOpenRequest(): InboxItem | undefined {
    const key = this.#toOpen;
    this.#toOpen = undefined;
    return key === undefined ? undefined : this.#inbox.state.items.find((item) => item.key === key);
  }

  /** What the request just taken asked to reach in its item, once. Call it right after {@link takeOpenRequest}. */
  takeOpenFocus(): SetupFocus | undefined {
    const focus = this.#toFocus;
    this.#toFocus = undefined;
    return focus;
  }

  /**
   * Asks the Inbox page to show the request form with focus in Message, as **New request** does,
   * such as the Try the sample card's first step. The page takes the request when it shows, or at
   * once if it's showing. With `message`, the form opens with it in Message, unless something is
   * typed there already.
   */
  requestNewRequest(message?: string): void {
    this.#newRequestAsked = true;
    this.#newRequestText = message;
    this.#tell();
  }

  /** Whether the page was asked for the request form, once: the request is cleared as it's taken. */
  takeNewRequest(): boolean {
    const asked = this.#newRequestAsked;
    this.#newRequestAsked = false;
    return asked;
  }

  /** The message {@link requestNewRequest} came with, once. Call it right after {@link takeNewRequest}. */
  takeNewRequestText(): string | undefined {
    const text = this.#newRequestText;
    this.#newRequestText = undefined;
    return text;
  }

  /**
   * Keeps a note for an item while its writer is somewhere else, such as a note held for a secret
   * while the secret goes to its field. It stays in memory, is never saved, and leaves with
   * {@link takeAside}.
   */
  setAside(key: string, note: string): void {
    this.#setAside.set(key, note);
  }

  /** The note set aside for an item, left in place: for a render that reads it before {@link takeAside}. */
  peekAside(key: string): string | undefined {
    return this.#setAside.get(key);
  }

  /** The note set aside for an item, once: it is removed as it is taken. */
  takeAside(key: string): string | undefined {
    const note = this.#setAside.get(key);
    this.#setAside.delete(key);
    return note;
  }

  /**
   * Calls `listener` after each ask and each change of the Inbox's items, so a page takes an ask
   * at once, or once the item it names has loaded. Returns a function that stops the calls.
   */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    const stopItems = this.#inbox.subscribe(listener);
    return () => {
      this.#listeners.delete(listener);
      stopItems();
    };
  }

  /** Drops the asks and notes, when the workspace closes. */
  dispose(): void {
    this.#toOpen = undefined;
    this.#toFocus = undefined;
    this.#newRequestAsked = false;
    this.#newRequestText = undefined;
    this.#setAside.clear();
    this.#listeners.clear();
  }

  #tell(): void {
    for (const listener of [...this.#listeners]) listener();
  }
}
