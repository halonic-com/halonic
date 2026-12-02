import { MonthBars } from "@halonicjs/studio-kit";
import { defineFeature } from "../../src/feature.ts";
import { createShell } from "../../src/shell.ts";
import { MapTarget } from "../../src/test-support/map-target.ts";
import { appWindowFor } from "../../src/window/app-windows.ts";
import { mountFocusedWindow } from "../../src/window/focused-window.tsx";
import { StudioWorkspace } from "../../src/window/studio-workspace.ts";

/**
 * Home's own window (`shell.rail-entry-window`) as the desktop app opens it, with Needs you and
 * Recent runs longer than a short window, so the end-to-end test can check that the page scrolls
 * inside its panel and the window, frame and all, stays put (HAL-22735). Below the fold a Spend
 * card draws the kit's MonthBars, whose screen-reader text is absolute: it must not make the
 * window taller (HAL-22787). `?served` opens it as the served page's `/?app=home` does
 * (`shell.phone-shortcut`).
 */
function rowsOf(what: string) {
  return function Rows() {
    return (
      <ul data-home-rows={what}>
        {Array.from({ length: 10 }, (_, index) => (
          <li key={index} className="h-12">{`${what} ${index + 1}`}</li>
        ))}
      </ul>
    );
  };
}

function SpendBars() {
  return (
    <MonthBars
      title="Acme spend"
      emptyText="No spend yet"
      months={["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"].map((label, index) => ({
        label,
        value: index + 1,
      }))}
    />
  );
}

const homeCards = defineFeature({
  id: "acme-home-cards",
  title: "Acme Home cards",
  register(studio) {
    studio.home.addCard({
      id: "needs-you",
      view: "NeedsYouRows",
      load: async () => ({ NeedsYouRows: rowsOf("Waiting") }),
    });
    studio.home.addCard({
      id: "recent-runs",
      view: "RecentRunsRows",
      load: async () => ({ RecentRunsRows: rowsOf("Run") }),
    });
    studio.home.addCard({
      id: "spend",
      view: "SpendBars",
      load: async () => ({ SpendBars }),
    });
  },
});

const shell = createShell({ features: [homeCards] });
const services = new MapTarget();
shell.services.instantiate(services);
const workspace = new StudioWorkspace({ toasts: shell.toasts, services, name: "Acme" });
const content = appWindowFor(shell, "home");
if (content === undefined) throw new Error("Home has no window of its own.");

const root = document.getElementById("root");
if (root === null) throw new Error("The page needs its #root element (home-window.html).");
mountFocusedWindow(root, {
  shell,
  ...content,
  workspace,
  host: new URLSearchParams(location.search).has("served") ? "served" : "desktop-app",
  language: "en",
  openStudio: () => undefined,
});
