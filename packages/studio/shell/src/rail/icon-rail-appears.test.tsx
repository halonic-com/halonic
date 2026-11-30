// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act, useState } from "react";
import { afterEach, expect, it } from "vitest";
import type { Registered } from "../points/point-store.ts";
import { homeRailEntry, type RailEntry } from "../points/rail.ts";
import { TabSet } from "../tabs/tab-set.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { IconRail } from "./icon-rail.tsx";

afterEach(unmountAll);

function entry(id: RailEntry["id"], label: string): Registered<RailEntry> {
  return {
    id,
    label,
    icon: id,
    order: 10,
    holds: [id],
    opens: id,
    shows: () => true,
    featureId: id,
  };
}

const home: Registered<RailEntry> = { ...homeRailEntry, featureId: "shell" };
const code = entry("code", "Code");
const inbox = entry("inbox", "Inbox");
const changes = entry("changes", "Changes");

/** The rail with `first` as its entries, and a way to give it other ones, as the facts do. */
function renderRail(first: readonly Registered<RailEntry>[]) {
  const tabs = new TabSet();
  let give: (entries: readonly Registered<RailEntry>[]) => void = () => undefined;
  function Rail() {
    const [entries, setEntries] = useState(first);
    give = setEntries;
    return <IconRail entries={entries} tabs={tabs} placeOfKind={() => undefined} />;
  }
  const container = render(<Rail />);
  const button = (name: string) =>
    container.querySelector(`nav [aria-label="${name}"]`) as HTMLButtonElement;
  /** The names of the entries that fade in. */
  const appeared = () =>
    [...container.querySelectorAll("nav li[data-rail-appeared]")].map((item) =>
      item.querySelector("[aria-label]")?.getAttribute("aria-label"),
    );
  const show = (entries: readonly Registered<RailEntry>[]) => act(() => give(entries));
  return { container, button, appeared, show };
}

// HAL-20673 rail flows, line 9: an entry that appears fades in, and nothing else moves.
verifies("shell.rail-entry-appears", () => {
  it("draws the entries of the rail's first draw at once, with no fade", () => {
    const { appeared, container } = renderRail([home, inbox, changes]);

    expect(appeared()).toEqual([]);
    expect(container.querySelectorAll("nav li")).toHaveLength(3);
  });

  it("fades in an entry that appears later, and none of the others", () => {
    const { appeared, show } = renderRail([home, inbox, changes]);

    show([home, code, inbox, changes]);
    expect(appeared()).toEqual(["Code"]);
  });

  it("fades with opacity alone, and not at all with reduced motion", () => {
    const { container, show } = renderRail([home, inbox]);

    show([home, code, inbox]);
    const classes = container.querySelector("nav li[data-rail-appeared]")?.className.split(" ");
    expect(classes).toEqual(
      expect.arrayContaining([
        "transition-opacity",
        "starting:opacity-0",
        "motion-reduce:transition-none",
      ]),
    );
    expect(classes?.some((name) => /translate|scale|transition-all/u.test(name))).toBe(false);
  });

  it("leaves the selection and the focus where they were when an entry appears above them", () => {
    const { container, button, show } = renderRail([home, inbox, changes]);
    const focused = button("Inbox");
    act(() => focused.focus());

    show([home, code, inbox, changes]);
    expect(document.activeElement).toBe(focused);
    expect(
      [...container.querySelectorAll('nav [aria-current="page"]')].map((element) =>
        element.getAttribute("aria-label"),
      ),
    ).toEqual(["Home"]);
  });

  it("doesn't start an entry's fade again when another one appears", () => {
    const { container, show } = renderRail([home, inbox]);

    show([home, code, inbox]);
    const item = container.querySelector("nav li[data-rail-appeared]");
    show([home, code, inbox, changes]);
    // The same element, so the browser keeps it as it is: a fade starts only on a new one.
    expect(container.querySelector("nav li[data-rail-appeared]")).toBe(item);
  });

  it("fades an entry in again when it comes back after it left", () => {
    const { appeared, show } = renderRail([home, code, inbox]);

    show([home, inbox]);
    show([home, code, inbox]);
    expect(appeared()).toEqual(["Code"]);
  });
});
