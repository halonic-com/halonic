import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { MenuIcon } from "../../src/icons/menu-icon.tsx";
import { PlaceIcon } from "../../src/icons/place-icon.tsx";
import { type PhoneTab, PhoneTabBar } from "../../src/phone-tab-bar/phone-tab-bar.tsx";

/**
 * The kit's real `PhoneTabBar` under a phone's column, as Studio's bottom navigation uses it: the
 * links Home, Inbox with 3 waiting, Runs with something running, and More. `?tabs=five` adds
 * Messenger, the longest name, with 2 unread after Home (HAL-21265). Home is picked; a tap picks
 * another tab.
 */
type Place = "home" | "messenger" | "inbox" | "runs" | "more";

const messenger: PhoneTab<Place> = {
  id: "messenger",
  label: "Messenger",
  href: "#messenger",
  icon: (filled) => <PlaceIcon name="team" filled={filled} />,
  count: { value: 2, name: "2 unread" },
};

const four: readonly PhoneTab<Place>[] = [
  {
    id: "home",
    label: "Home",
    href: "#home",
    icon: (filled) => <PlaceIcon name="home" filled={filled} />,
  },
  {
    id: "inbox",
    label: "Inbox",
    href: "#inbox",
    icon: (filled) => <PlaceIcon name="inbox" filled={filled} />,
    count: { value: 3, name: "3 waiting" },
  },
  {
    id: "runs",
    label: "Runs",
    href: "#runs",
    icon: (filled) => <PlaceIcon name="runs" filled={filled} />,
    running: { name: "1 running" },
  },
  { id: "more", label: "More", href: "#more", icon: () => <MenuIcon /> },
];

const [home, ...afterHome] = four;
const five = home === undefined ? four : [home, messenger, ...afterHome];
const tabs = new URLSearchParams(location.search).get("tabs") === "five" ? five : four;

function Page() {
  const [selected, setSelected] = useState<Place>("home");
  return (
    <div className="flex h-dvh flex-col bg-surface text-fg">
      <main className="min-h-0 flex-1 p-4">
        <h1 className="text-title">Phone tab bar</h1>
      </main>
      <PhoneTabBar label="Places" tabs={tabs} selected={selected} onSelect={setSelected} />
    </div>
  );
}

const root = document.getElementById("root");
if (root === null) throw new Error("The page needs its #root element (phone-tab-bar.html).");
createRoot(root).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
