import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { List } from "../../src/list/list.tsx";
import type { ListProps, ListRow } from "../../src/list/list-props.ts";

/**
 * The kit's real `List` in each of its looks, bordered, `flush`, `flush="rounded"` and `plain`,
 * with Sorter picked and Writer the open (`current`) row, so a browser can show the outline both
 * rows get in forced colours and with more contrast (HAL-22197). `?cells=one` leaves out the
 * checkbox and More columns, so a row is a single cell. The plain List's rows have a hover action,
 * "Mark as unread", which counts what it was pressed for under the lists.
 */
type Agent = "sorter" | "writer" | "checker";

const oneCell = new URLSearchParams(location.search).get("cells") === "one";

const names: readonly (readonly [Agent, string])[] = [
  ["sorter", "Sorter"],
  ["writer", "Writer"],
  ["checker", "Checker"],
];

const rows: readonly ListRow<Agent>[] = names.map(([id, title]) => ({
  id,
  title,
  meta: "Sent 1 email",
  ...(oneCell ? {} : { more: { label: `More actions for ${title}`, onClick: () => undefined } }),
}));

const looks: readonly (readonly [string, Pick<ListProps<Agent>, "flush" | "plain">])[] = [
  ["bordered", {}],
  ["flush", { flush: true }],
  ["flush-rounded", { flush: "rounded" }],
  ["plain", { plain: true }],
];

function Page() {
  const [selected, setSelected] = useState<ReadonlySet<Agent>>(new Set<Agent>(["sorter"]));
  const [marked, setMarked] = useState<readonly string[]>([]);
  const plainRows = rows.map((row) => ({
    ...row,
    hoverAction: {
      label: "Mark as unread",
      spokenLabel: `Mark as unread: ${row.title}`,
      onClick: () => setMarked((before) => [...before, row.title]),
    },
  }));
  const toggle = (id: Agent) => {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  };
  return (
    <main className="flex min-h-dvh flex-col gap-6 bg-surface p-6 text-fg">
      <h1 className="text-title">List row outline</h1>
      {looks.map(([look, props]) => (
        <section key={look} data-look={look} className="w-96">
          <List
            label={`Agents, ${look}`}
            rows={props.plain === true ? plainRows : rows}
            current="writer"
            selection={{ selected, onToggle: toggle }}
            {...(oneCell ? {} : { onOpen: () => undefined })}
            {...props}
          />
        </section>
      ))}
      <p data-marked>Marked as unread: {marked.join(", ")}</p>
    </main>
  );
}

const root = document.getElementById("root");
if (root === null) throw new Error("The page needs its #root element (list-row-outline.html).");
createRoot(root).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
