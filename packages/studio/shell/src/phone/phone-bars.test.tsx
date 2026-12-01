// @vitest-environment jsdom

import { createToastStore } from "@halonicjs/studio-kit";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createAnnouncer } from "../announcer/announcer.ts";
import { createCloseStack } from "../close-stack/close-stack.ts";
import { createShellEngine } from "../engine/engine-connection.ts";
import { ShellFrame } from "../frame/shell-frame.tsx";
import { showPlace } from "../points/frame.ts";
import type { RailEntry } from "../points/rail.ts";
import { FakeMediaQueries } from "../test-support/fake-media-query.ts";
import { FakeTimers } from "../test-support/fake-timers.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { BottomNavigation, type BottomNavigationPlace } from "./bottom-navigation.tsx";
import { PhoneTopBar } from "./phone-top-bar.tsx";

let media: FakeMediaQueries;
let uninstall: () => void;

beforeEach(() => {
  media = new FakeMediaQueries(400);
  uninstall = media.install();
});

afterEach(() => {
  unmountAll();
  uninstall();
});

const places = [
  showPlace("home", undefined),
  showPlace("inbox", { mark: "count", value: 3, spoken: "3 waiting" }),
  showPlace("workflows", undefined),
  showPlace("runs", { mark: "running", value: 1, spoken: "1 running" }),
];

/** Messenger's rail entry as its feature adds it, here opening `opens`. */
function messengerEntry(opens: string | undefined): RailEntry {
  return {
    id: "messenger",
    label: "Messenger",
    icon: "messenger",
    order: 30,
    holds: ["messenger"],
    opens,
    shows: () => true,
  };
}

function renderNavigation(
  current: BottomNavigationPlace,
  shown = places,
  rail?: readonly RailEntry[],
) {
  const picked: BottomNavigationPlace[] = [];
  const container = render(
    <BottomNavigation
      places={shown}
      rail={rail}
      current={current}
      onSelect={(place) => picked.push(place)}
    />,
  );
  const links = [...container.querySelectorAll<HTMLAnchorElement>('nav[aria-label="Places"] a')];
  const link = (place: string) =>
    links.find((a) => a.getAttribute("aria-label")?.startsWith(place)) as HTMLAnchorElement;
  return { container, picked, links, link };
}

verifies("shell.phone-bars", () => {
  it("keeps the bars on screen in a 568px window, scrolling the column as one only at 25em", () => {
    const timers = new FakeTimers();
    const announcer = createAnnouncer({ timers });
    const container = render(
      <ShellFrame
        announcer={announcer}
        closeStack={createCloseStack()}
        engine={createShellEngine(announcer, timers)}
        toasts={createToastStore()}
        language="en"
        phoneTopBar={<PhoneTopBar title="Inbox" />}
        phoneNavigation={<BottomNavigation places={places} current="inbox" onSelect={() => {}} />}
      >
        <h1>Needs you</h1>
      </ShellFrame>,
    );
    // `short` is a dialog's 36em (576px): an iPhone SE's 568px window lost both bars under it, with
    // 454px still free between them (HAL-22592). The real layout is checked in e2e/short-phone.
    const column = container.querySelector('[data-layout="phone"] > div') as HTMLElement;
    const main = column.querySelector("main");
    for (const element of [column, main?.parentElement, main]) {
      expect(element?.className).not.toContain("short:");
    }
    expect(column.className).toContain("cramped:overflow-y-auto");
  });

  it("shows the top bar, the page and the bottom navigation in that order on a phone", () => {
    const timers = new FakeTimers();
    const announcer = createAnnouncer({ timers });
    const container = render(
      <ShellFrame
        announcer={announcer}
        closeStack={createCloseStack()}
        engine={createShellEngine(announcer, timers)}
        toasts={createToastStore()}
        language="en"
        titleBar={<button type="button">Forward</button>}
        phoneTopBar={<PhoneTopBar title="Inbox" />}
        phoneNavigation={<BottomNavigation places={places} current="inbox" onSelect={() => {}} />}
      >
        <h1>Needs you</h1>
      </ShellFrame>,
    );
    const column = container.querySelector('[data-layout="phone"] > div') as HTMLElement;
    const rows = [...column.children];
    expect(rows[0]?.tagName).toBe("HEADER");
    expect(rows[0]?.textContent).toBe("Inbox");
    expect(rows.at(-1)?.tagName).toBe("NAV");
    expect(column.querySelector("main")?.textContent).toBe("Needs you");
    expect(container.textContent).not.toContain("Forward");

    // In a cramped window the column scrolls as one, so the bars scroll away with the page, and
    // the content still fills the room between them (HAL-12665). The desktop keeps its scroller.
    expect(column.className).toContain("cramped:overflow-y-auto");
    expect(column.querySelector("main")?.parentElement?.className).toContain(
      "cramped:flex-[1_0_auto]",
    );
    expect(column.querySelector("main")?.className).toContain("cramped:overflow-visible");

    act(() => media.resize(1440));
    expect(container.querySelector("main")?.className).not.toContain("cramped:");
    expect(container.querySelector("nav")).toBeNull();
    expect(container.textContent).not.toContain("Inbox");
    expect(container.textContent).toContain("Forward");
  });

  it("shows Back before the title under the top of a place, and goes back when it's pressed", () => {
    let backs = 0;
    const container = render(<PhoneTopBar title="Support reply" onBack={() => backs++} />);
    const bar = container.querySelector("header") as HTMLElement;
    const back = bar.querySelector('button[aria-label="Back"]') as HTMLButtonElement;
    expect(bar.firstElementChild).toBe(back);
    expect(bar.querySelector("p")?.textContent).toBe("Support reply");
    // A long name wraps to a second line and is cut only after two (HAL-14489, PT2).
    expect(bar.querySelector("p")?.className).toContain("line-clamp-2");
    expect(bar.querySelector("p")?.className).not.toContain("truncate");
    // 56px below the notch, not 56px counting it (HAL-4676): the kit utility adds the two.
    expect(bar.className.split(" ")).toContain("phone-top-bar");
    expect(bar.className).not.toContain("min-h-phone-bar");
    expect(bar.className).not.toContain("pt-safe");
    act(() => back.click());
    expect(backs).toBe(1);
  });

  it("shows no Back at the top of a place, and the title starts 16px in", () => {
    const container = render(
      <PhoneTopBar title="Inbox" actions={<button type="button">Search</button>} />,
    );
    expect(container.querySelector('button[aria-label="Back"]')).toBeNull();
    expect(container.querySelector("p")?.className).toContain("ps-3");
    expect(container.querySelector("header")?.lastElementChild?.textContent).toBe("Search");
  });

  it("names each place with its signal, in the fixed order, and marks where you are", () => {
    const { links, link, container } = renderNavigation("inbox");
    expect(links.map((a) => a.getAttribute("aria-label"))).toEqual([
      "Home",
      "Inbox, 3 waiting",
      "Runs, 1 running",
      "More",
    ]);
    expect(links.map((a) => a.getAttribute("aria-current"))).toEqual([null, "page", null, null]);
    expect(link("Inbox").querySelector("[data-place-icon]")?.getAttribute("data-place-icon")).toBe(
      "inbox-filled",
    );
    expect(link("Home").querySelector("[data-place-icon]")?.getAttribute("data-place-icon")).toBe(
      "home",
    );
    const nav = container.querySelector("nav") as HTMLElement;
    expect(nav.className).toContain("min-h-phone-bar");
    expect(nav.className).toContain("pb-safe-inset");
  });

  it("draws the count and the running dot at the icon, hidden from the link's name", () => {
    const { link, container } = renderNavigation("home");
    // The kit's tab bar draws it (HAL-20106): the shell no longer has a copy of its own.
    const nav = container.querySelector('nav[aria-label="Places"]') as HTMLElement;
    expect(nav.className).toContain("border-t border-border");
    expect(link("Runs").getAttribute("href")).toBe("#runs");
    const icon = link("Inbox").querySelector(".relative");
    const count = icon?.nextElementSibling;
    expect(count?.getAttribute("aria-hidden")).toBe("true");
    expect(count?.textContent).toContain("3");
    // The count follows the 20px icon in the pill, 2px past its end, as wide as the icon for one
    // or two digits, so the pair fills the 56px pill with 6px either side (G13). It grows away
    // from the icon for "99+" or a warning mark (HAL-20667).
    expect(count?.className.split(" ")).toContain("w-icon-md");
    expect(count?.parentElement?.className.split(" ")).toEqual(
      expect.arrayContaining(["gap-0.5", "ps-1.5", "pe-2"]),
    );
    // The running dot stays at the icon's corner, so that pill keeps its fixed 56px.
    expect(link("Runs").querySelector(".relative")?.nextElementSibling).toBeNull();
    expect(link("Runs").querySelector(".relative")?.parentElement?.className.split(" ")).toContain(
      "w-14",
    );
    // A flex backing, so the count fills it rather than sitting on a text line's baseline.
    expect(count?.className.split(" ")).toContain("flex");
    const dot = link("Runs").querySelector('[aria-hidden="true"].absolute');
    expect(dot?.className).toContain("bg-running");
    expect(dot?.className).toContain("ring-surface");
    expect(link("More").querySelector(".absolute")).toBeNull();
  });

  it("shows only the places the features added, and More always", () => {
    const { links } = renderNavigation("home", [showPlace("home", undefined)]);
    expect(links.map((a) => a.getAttribute("aria-label"))).toEqual(["Home", "More"]);
  });

  it("shows Home, Messenger, Inbox, Runs and More in that order, each with its name as text", () => {
    const { links, link } = renderNavigation("messenger", places, [messengerEntry("messenger")]);
    // The name is text under the icon, not only the link's accessible name.
    expect(links.map((a) => a.lastElementChild?.textContent)).toEqual([
      "Home",
      "Messenger",
      "Inbox",
      "Runs",
      "More",
    ]);
    expect(links.map((a) => a.lastElementChild?.getAttribute("aria-hidden"))).toEqual(
      links.map(() => null),
    );
    expect(links.map((a) => a.getAttribute("aria-label"))).toEqual([
      "Home",
      "Messenger",
      "Inbox, 3 waiting",
      "Runs, 1 running",
      "More",
    ]);
    expect(link("Messenger").getAttribute("aria-current")).toBe("page");
    expect(link("Messenger").getAttribute("href")).toBe("#messenger");
    // The kit has no Messenger drawing yet, so the tab shows the rail's dashed ring until then.
    expect(link("Messenger").querySelector("svg")).not.toBeNull();
    expect(link("Messenger").querySelector("[data-place-icon]")).toBeNull();
  });

  it("shows Messenger as soon as its entry opens its page, and not before", () => {
    const names = (rail?: readonly RailEntry[]) =>
      renderNavigation("home", places, rail).links.map((a) => a.lastElementChild?.textContent);
    // The entry alone decides: once it opens Messenger's page, the tab is there.
    expect(names([messengerEntry("messenger")])).toContain("Messenger");
    // No page to open, another page, no entry shown for the folder, or no rail at all: no tab.
    expect(names([messengerEntry(undefined)])).toEqual(["Home", "Inbox", "Runs", "More"]);
    expect(names([messengerEntry("team")])).toEqual(["Home", "Inbox", "Runs", "More"]);
    expect(names([])).toEqual(["Home", "Inbox", "Runs", "More"]);
    expect(names()).toEqual(["Home", "Inbox", "Runs", "More"]);
  });

  it("passes a tap on Messenger on", () => {
    const { link, picked } = renderNavigation("inbox", places, [messengerEntry("messenger")]);
    act(() => link("Messenger").click());
    expect(picked).toEqual(["messenger"]);
  });

  it("passes a tap on its place on", () => {
    const { link, picked } = renderNavigation("inbox");
    act(() => link("Runs").click());
    act(() => link("Inbox").click());
    expect(picked).toEqual(["runs", "inbox"]);
  });
});
