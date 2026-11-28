import { AgentItemCard, type AgentItemCardProps } from "@halonicjs/studio-feature-inbox/api";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

/*
 * The click test's item verdicts card (`inbox.card-bar-reach`, HAL-21255): a made-up agent asks for
 * a verdict on each of two posts, and its answer always fails to send. The card sits in a column
 * as tall as the window, laid out the way the Inbox's item pane bounds its card, so the spec can
 * measure where Submit and the failure line end up.
 *
 * With `?card=cannot-run` it shows instead an agent's card whose stepper Halonic can't run, for 17
 * reasons (`inbox.cannot-run-reach`, HAL-21310), so the spec can measure where Decline ends up.
 */

const asked = new Date(2026, 10, 28, 10, 0);

const source: AgentItemCardProps["source"] = {
  id: "acme-source",
  provider: "paperclip",
  label: "Paperclip · Acme",
  state: { kind: "online", asOf: asked.toISOString() },
};

const verdicts = ["Teaser post", "Recap post"].map((post) => ({
  id: post,
  prompt: post,
  selection: "single" as const,
  required: true,
  options: [
    { id: "approve", label: "Approve" },
    { id: "reject", label: "Reject" },
    { id: "defer", label: "Defer" },
  ],
}));

const item: AgentItemCardProps["item"] = {
  id: "acme-item-verdicts",
  source: source.id,
  from: { kind: "agent", agent: "acme-agent-robin", name: "Robin" },
  question: "Review the Acme launch posts",
  options: [],
  questions: verdicts,
  attachments: [],
  createdAt: asked.toISOString(),
  state: { kind: "open" },
};

/** The 17 reasons that pushed Decline under the card's and the window's edge on HAL-21305. */
const reasons = Array.from(
  { length: 17 },
  (_, index) => `Step ${index + 1} asks for \`acme-tool-${index + 1}\`, which isn't installed.`,
);

const cannotRunItem: AgentItemCardProps["item"] = {
  id: "acme-item-cannot-run",
  source: source.id,
  from: { kind: "agent", agent: "acme-agent-robin", name: "Robin" },
  question:
    "Set up the Acme release\n\nThe release of acme/app needs its tools set up before Monday. Run the stepper below, or decline it and I'll ask the team.",
  options: [],
  attachments: [],
  createdAt: asked.toISOString(),
  state: { kind: "open" },
};

const cannotRun = new URLSearchParams(window.location.search).get("card") === "cannot-run";

const root = document.getElementById("root");
if (root === null) {
  throw new Error("The card bar reach page needs its #root element (card-bar-reach.html).");
}
createRoot(root).render(
  <StrictMode>
    {/* The window, then the item pane (itemPaneClass) and the column that holds its open cards. */}
    <div className="flex h-dvh flex-col bg-surface text-fg">
      <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
        <p className="p-4 text-small text-fg-muted">1 of 6</p>
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto">
          <AgentItemCard
            item={cannotRun ? cannotRunItem : item}
            source={source}
            now={() => asked}
            answer={() => Promise.reject(new Error("The source didn't answer."))}
            readAttachment={() => new Promise(() => undefined)}
            {...(cannotRun ? { cannotRun: reasons } : {})}
          />
        </div>
      </div>
    </div>
  </StrictMode>,
);
