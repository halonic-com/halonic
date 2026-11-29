// How a refusal from a tool listing shows in the workspace's integration
// status (`ports.untrusted-tool-listings`). `readToolListing` already cuts
// and escapes the text a server wrote in a refusal's name and reason, so
// this only puts the parts together into one line.

import type { ToolRefusal } from "@halonicjs/kernel-base";
import { escapeListedText } from "@halonicjs/kernel-base";

/** What the status says the host did, for each kind of refusal. */
const whatWasRefused: Record<Exclude<ToolRefusal["refused"], "keyword">, string> = {
  tool: "left out",
  listing: "left out the listing",
};

/**
 * One line of plain text for a refusal, for the workspace's integration
 * status. Never give it to the model: it repeats what the server wrote.
 * Show it as text, not as Markdown or HTML.
 *
 * The name and the reason are shown as `readToolListing` made them: text
 * from the listing in them is already cut to 64 characters and escaped. The
 * source's id comes from the workspace, which may itself be untrusted, so it
 * is escaped the same way.
 *
 * @example
 * refusalStatusLine({ source: "notes", name: "look up", refused: "tool", reason: "its name breaks the name rule" });
 * // 'notes: left out "look up": its name breaks the name rule'
 * refusalStatusLine({ source: "notes", refused: "listing", reason: "the listing isn't a list of tools" });
 * // "notes: left out the listing: the listing isn't a list of tools"
 * refusalStatusLine({ source: "notes", name: "look up", refused: "keyword", reason: "dropped the keyword at /pattern" });
 * // 'notes: "look up": Halonic left out part of its arguments: dropped the keyword at /pattern'
 */
export function refusalStatusLine(refusal: ToolRefusal): string {
  const source = escapeListedText(refusal.source);
  const name = refusal.name === undefined ? "" : ` "${refusal.name}"`;
  if (refusal.refused === "keyword") {
    // The words of the listed-tools review, so the status and the review say it the same way.
    return `${source}:${name}${name === "" ? "" : ":"} Halonic left out part of its arguments: ${refusal.reason}`;
  }
  const what = whatWasRefused[refusal.refused];
  return `${source}: ${what}${name}: ${refusal.reason}`;
}
