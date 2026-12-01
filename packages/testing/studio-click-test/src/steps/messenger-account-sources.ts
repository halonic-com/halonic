import type { StepContext } from "../runner.ts";
import { xpathString } from "../screen.ts";
import { words } from "../words.ts";
import { listWaitMs } from "./messenger-list.ts";

/**
 * The account switcher's open menu, the one with its Settings › Connections row: an unscoped
 * `[last()]` found a row the switcher's menu doesn't show (run 46220264107).
 */
const switcherMenu = `//*[@role='menu'][.//*[@role='menuitem'][contains(., ${xpathString(words.switcher.settings)})]]`;

/** The switcher's rows for the two accounts the account pins step uses. */
export const accountRows = {
  /** The Connect Paperclip step's account, the switcher's first row: Connections lists it first. */
  first: `(${switcherMenu}//*[@role='menuitemradio'])[1]`,
  /** The account the step adds, the switcher's last row. */
  second: `(${switcherMenu}//*[@role='menuitemradio'])[last()]`,
} as const;

/** An account in the switcher: the row that picks it, and whether the list shows only its chats. */
export interface Account {
  readonly name: string;
  readonly pick: string;
  readonly isShown: (sources: readonly string[]) => boolean;
}

/** The two accounts, told apart by the source of the Connect Paperclip step's account, the only one at the start. */
export interface Accounts {
  readonly first: Account;
  readonly second: Account;
}

/**
 * The accounts once `first`, the Connect Paperclip step's account's source, is known. A read that failed lists no
 * source, so it never reads as either account being shown.
 */
export function accountsAfter(first: string): Accounts {
  const one = (sources: readonly string[]) => sources.length === 1;
  return {
    first: {
      name: "the first account",
      pick: accountRows.first,
      isShown: (sources) => one(sources) && sources[0] === first,
    },
    second: {
      name: "the second account",
      pick: accountRows.second,
      isShown: (sources) => one(sources) && sources[0] !== first,
    },
  };
}

/** The listed rows' sources, each once, and the driver's error when the read failed. */
export interface Listed {
  readonly sources: readonly string[];
  readonly unread?: string;
}

/** Says what a read of the sources found, for a failure's note. */
export function sourcesNote(listed: Listed): string {
  const sources = listed.sources.join(", ") || "none";
  return listed.unread === undefined ? sources : `${sources} (the read failed: ${listed.unread})`;
}

/**
 * The sources of the Messenger's listed rows, once `wanted` holds them or after `listWaitMs`.
 * Run 46254030366 pinned "the second account's" chat before the switch had landed, so it was
 * filed under the first account's source.
 */
export async function sourcesWithin(
  context: StepContext,
  wanted: (sources: readonly string[]) => boolean,
): Promise<Listed> {
  let listed = await listedSources(context);
  for (let waited = 0; !wanted(listed.sources) && waited < listWaitMs; waited += 1_000) {
    await context.sleep(1_000);
    listed = await listedSources(context);
  }
  return listed;
}

/** The source of a row id, `<source>:chat:<id>` or, for a channel, `<source>:channel:<id>`. */
function sourceOf(rowId: string): string {
  return rowId.split(/:(?:chat|channel):/)[0] ?? rowId;
}

/** Reads the listed rows' sources from their `data-row-id`. */
async function listedSources(context: StepContext): Promise<Listed> {
  const script = `const done = arguments[arguments.length - 1];
    done(JSON.stringify([...document.querySelectorAll("li[data-row-id]")].map(
      (row) => row.getAttribute("data-row-id"))));`;
  let found: unknown;
  try {
    found = await context.driver.runAsync(script, []);
  } catch (error) {
    return { sources: [], unread: String(error) };
  }
  const text = String(found);
  try {
    const parsed: unknown = JSON.parse(text);
    if (Array.isArray(parsed)) return { sources: [...new Set(parsed.map(String).map(sourceOf))] };
  } catch {
    // Not JSON: said below, as a read that failed.
  }
  return { sources: [], unread: `not a list of row ids: ${text}` };
}

/**
 * The pins the page keeps on the device and the rows it lists, each with its source. Run
 * 46233833473 pinned Ledger and Scout in the first account, yet they stopped counting once the
 * second account went: this says which account's source they were kept under.
 */
export async function storedPins(context: StepContext): Promise<string> {
  const script = `const done = arguments[arguments.length - 1];
    const rows = [...document.querySelectorAll("li[data-row-id]")].map(
      (row) => row.getAttribute("data-row-id") + "=" + row.innerText.split("\\n")[0]);
    done("Stored pins: " + (localStorage.getItem("halonic.messenger.pins") ?? "none") +
      ". Rows: " + rows.join(", ") + ".");`;
  const found = await context.driver.runAsync(script, []).catch((error: unknown) => String(error));
  return typeof found === "string" ? found : "";
}

/**
 * The entries of the menus the page shows, and the stored pins. Run 46249345979 opened a chat's
 * ··· menu with no "Pin chat": this says whether it offered "Unpin chat" instead.
 */
export async function menuEntries(context: StepContext): Promise<string> {
  const script = `const done = arguments[arguments.length - 1];
    const entries = [...document.querySelectorAll("[role='menuitem']")].map(
      (entry) => entry.innerText.trim());
    done("Menu: " + (entries.join(", ") || "none") + ".");`;
  const found = await context.driver.runAsync(script, []).catch((error: unknown) => String(error));
  const entries = typeof found === "string" ? found : "";
  return `${entries} ${await storedPins(context)}`;
}
