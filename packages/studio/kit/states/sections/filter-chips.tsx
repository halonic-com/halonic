import { useId } from "react";
import { FilterChip } from "../../src/filter-chips/filter-chip.tsx";
import { FilterChips, type FilterOneOfOption } from "../../src/filter-chips/filter-chips.tsx";
import { CloseIcon } from "../../src/icons/close-icon.tsx";
import type { PartSection } from "../state-table.tsx";

const hubs = [
  { value: "all", label: "All" },
  { value: "acme", label: "acme" },
  { value: "beta", label: "beta" },
];

const places = [
  { value: "agents", label: "Agents" },
  { value: "routines", label: "Routines and their schedules" },
];

const kinds: readonly FilterOneOfOption[] = [
  { value: "skill", label: "Skills", count: { value: 2, name: "2 new" } },
  {
    value: "connector",
    label: "Connectors",
    count: { value: 1, tone: "danger", name: "1 problem" },
  },
  { value: "agent", label: "Agents", count: { value: 3, tone: "danger", name: "3 problems" } },
];

function Chips() {
  return (
    <>
      <FilterChips label="Hub" options={hubs} value="acme" onChange={() => undefined} />
      <FilterChips label="Library" options={kinds} value="connector" onChange={() => undefined} />
      <FilterChips
        label="Filters"
        pickers={[
          {
            label: "Hub",
            all: "All hubs",
            options: hubs.slice(1),
            value: undefined,
            onChange: () => undefined,
          },
          {
            label: "In",
            all: "Everything",
            options: places,
            value: "routines",
            onChange: () => undefined,
          },
        ]}
        toggles={[{ label: "Test runs", pressed: false, onChange: () => undefined }]}
      />
      <ChipParts />
    </>
  );
}

const dot = <span className="size-2 rounded-full bg-accent" />;

/** `FilterChip` in a row the screen lays out itself, as the Inbox's project line does. */
function ChipParts() {
  return (
    <div className="flex min-w-0 items-center gap-2 px-4 py-2">
      <FilterChip label="All" name="All projects" pressed count={{ value: 7, name: "7 waiting" }} />
      <FilterChip label="acme" pressed={false} leading={dot} narrows />
      <FilterChip label="beta" pressed leading={dot} trailing={<CloseIcon />} narrows />
      <FilterChip label="+2" name="2 more projects" />
    </div>
  );
}

function UnavailableChips() {
  const reason = useId();
  return (
    <>
      <FilterChips
        label="Filters"
        toggles={[
          {
            label: "Test runs",
            pressed: false,
            onChange: () => undefined,
            unavailable: { reason },
          },
          { label: "Failed", pressed: true, onChange: () => undefined, unavailable: { reason } },
        ]}
      />
      <span id={reason} className="self-center text-small text-fg-muted">
        No runs yet.
      </span>
    </>
  );
}

export const filterChipsSection: PartSection = {
  id: "filter-chips",
  number: "15.7",
  name: "FilterChips",
  order:
    "kit 15.7 · left to right: a one-of row with acme on; a one-of row with counts: Skills off with an accent count, Connectors on with a danger count, Agents off with a danger count; then a picker with nothing picked, a picker with a long value picked (an ellipsis at 160px), an off toggle; then the FilterChip part in a row of its own: All on with a count, acme off with a dot, beta on with a dot and a × (no check), +2",
  notApplicable: "error (a filter can't be wrong)",
  rows: [
    { name: "Default", copies: () => <Chips /> },
    { name: "Hover", force: "hover", target: "input, button", copies: () => <Chips /> },
    { name: "Focus", force: "focus", target: "input, button", copies: () => <Chips /> },
    { name: "Unavailable", copies: () => <UnavailableChips /> },
  ],
};
