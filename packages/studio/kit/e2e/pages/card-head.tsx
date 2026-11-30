import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Card } from "../../src/card/card.tsx";

/**
 * The kit's real `Card` heads in a page column with 16px at its sides, as a settings page draws
 * them (HAL-22250): two titles with an owner's note that don't fit on one row in a 360px phone
 * (at 390px "When a customer leaves" still doesn't, and "Payment account" fits only where the
 * browser draws the words narrower, as WebKit does), a short pair that fits, and a title that is
 * wider than a phone's card on its own.
 */
const heads = [
  { title: "Payment account", note: "Only owners can change this" },
  { title: "When a customer leaves", note: "Owners can change these" },
  { title: "Team", note: "Acme" },
  {
    title: "What happens to a customer's plan and unused credit when they leave",
    note: "Owners can change these",
  },
] as const;

function Page() {
  return (
    <main className="flex flex-col gap-4 bg-canvas p-4">
      {heads.map(({ title, note }) => (
        <Card
          key={title}
          title={title}
          headingLevel={2}
          actions={<span className="text-small text-fg-subtle">{note}</span>}
        >
          <span className="text-small text-fg-muted">The card's content.</span>
        </Card>
      ))}
    </main>
  );
}

const root = document.getElementById("root");
if (root === null) throw new Error("The page needs its #root element (card-head.html).");
createRoot(root).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
