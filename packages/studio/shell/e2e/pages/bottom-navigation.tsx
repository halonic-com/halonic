import { createToastStore } from "@halonicjs/studio-kit";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createAnnouncer } from "../../src/announcer/announcer.ts";
import { systemTimers } from "../../src/announcer/timers.ts";
import { createCloseStack } from "../../src/close-stack/close-stack.ts";
import { createShellEngine } from "../../src/engine/engine-connection.ts";
import { ShellFrame } from "../../src/frame/shell-frame.tsx";
import {
  BottomNavigation,
  type BottomNavigationPlace,
} from "../../src/phone/bottom-navigation.tsx";
import { PhoneTopBar } from "../../src/phone/phone-top-bar.tsx";
import { showPlace } from "../../src/points/frame.ts";
import type { RailEntry } from "../../src/points/rail.ts";

/**
 * The phone's frame with its real top bar and bottom navigation, the user in the place the
 * `place` query parameter names: `home` (the default), `messenger`, `inbox`, `runs` or `more`.
 * Messenger's tab is there too, from a rail entry that opens its page, so the bar has all five.
 * Inbox carries its count and Runs the running dot, so every item has its widest look. The page has
 * a line far wider than a phone, as a real page's text does, so a frame that takes its width from
 * its content runs off the window (C606). The `long` parameter makes the page long enough to
 * scroll (HAL-22592), and ends with an `sr-only` line below the fold (HAL-22659).
 */
const places = [
  showPlace("home", undefined),
  showPlace("inbox", { mark: "count", value: 12, spoken: "12 waiting" }),
  showPlace("runs", { mark: "running", value: 1, spoken: "1 running" }),
];
const rail: readonly RailEntry[] = [
  {
    id: "messenger",
    label: "Messenger",
    icon: "messenger",
    order: 30,
    holds: ["messenger"],
    opens: "messenger",
    shows: () => true,
  },
];
const titles: Record<BottomNavigationPlace, string> = {
  home: "Home",
  messenger: "Messenger",
  inbox: "Inbox",
  runs: "Runs",
  more: "More",
};
const asked = new URLSearchParams(location.search).get("place");
const current: BottomNavigationPlace =
  asked === "messenger" || asked === "inbox" || asked === "runs" || asked === "more"
    ? asked
    : "home";

/** With `long`, the page has 40 rows, so it scrolls in any phone window. */
const long = new URLSearchParams(location.search).has("long");

const announcer = createAnnouncer({ timers: systemTimers });

const root = document.getElementById("root");
if (root === null) {
  throw new Error("The bottom navigation page needs its #root element (bottom-navigation.html).");
}
createRoot(root).render(
  <StrictMode>
    <ShellFrame
      announcer={announcer}
      closeStack={createCloseStack()}
      engine={createShellEngine(announcer, systemTimers)}
      toasts={createToastStore()}
      language="en"
      phoneTopBar={<PhoneTopBar title={titles[current]} />}
      phoneNavigation={
        <BottomNavigation
          places={places}
          rail={rail}
          current={current}
          onSelect={() => undefined}
        />
      }
    >
      <h1 className="p-4">{titles[current]}</h1>
      <p className="p-4">
        Reply to the support question about the workflow that stopped overnight, then run your first
        workflow from the guide card and check that each of its steps finished.
      </p>
      {long ? (
        <>
          <ul>
            {Array.from({ length: 40 }, (_, index) => (
              <li key={index} className="h-12 px-4">{`Run ${index}`}</li>
            ))}
          </ul>
          {/* Absolutely placed, as the kit's month bars end (HAL-22659). */}
          <p className="sr-only">40 runs in the last 3 months.</p>
        </>
      ) : null}
    </ShellFrame>
  </StrictMode>,
);
