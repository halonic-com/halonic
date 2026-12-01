import {
  type AppWindowContent,
  type AppWindowId,
  appWindowFor,
  type Shell,
} from "@halonicjs/studio-shell";

/**
 * The address's query parameter that names the sub-app a shortcut opens alone
 * (`shell.phone-shortcut`).
 */
export const shortcutParameter = "app";

/**
 * The sub-apps an address can open alone: those with a window of their own on the desktop
 * (`shell.rail-entry-window`). Settings isn't one, as it is no sub-app.
 */
const shortcutApps: readonly AppWindowId[] = [
  "home",
  "code",
  "library",
  "messenger",
  "inbox",
  "runs",
  "changes",
];

/**
 * The sub-app the served Studio's address opens alone (`shell.phone-shortcut`), such as
 * `/?app=inbox`, as its own window draws it on the desktop: the focused app its feature added, else
 * the rail entry's page. `undefined` for the normal address, and for one naming a sub-app this
 * Studio doesn't have, so it opens in today's layout.
 *
 * @example
 * shortcutAppOf(window, shell); // at "/?app=inbox": { app: { id: "inbox", title: "Inbox", … } }
 */
export function shortcutAppOf(page: object, shell: Shell): AppWindowContent | undefined {
  const asked = new URLSearchParams(searchOf(page)).get(shortcutParameter);
  const id = shortcutApps.find((app) => app === asked);
  if (id === undefined || shell.contributions.rail.entry(id) === undefined) return undefined;
  return appWindowFor(shell, id);
}

/**
 * The served Studio's normal address, the page's own without the shortcut's query, which a
 * sub-app opened alone goes to for Studio, as the desktop brings Studio's window forward.
 *
 * @example
 * normalAddressOf(window); // at "https://acme.example/studio/?app=inbox": "/studio/"
 */
export function normalAddressOf(page: object): string {
  const location = locationOf(page);
  return location?.pathname ?? "/";
}

/** The page's query, such as `?app=inbox`, or none when the page has no location. */
function searchOf(page: object): string {
  return locationOf(page)?.search ?? "";
}

/** The page's location, or `undefined` for a page without one. */
function locationOf(page: object): Pick<Location, "pathname" | "search"> | undefined {
  if (!("location" in page)) return undefined;
  const { location } = page;
  if (typeof location !== "object" || location === null) return undefined;
  const pathname: unknown = Reflect.get(location, "pathname");
  const search: unknown = Reflect.get(location, "search");
  if (typeof pathname !== "string" || typeof search !== "string") return undefined;
  return { pathname, search };
}
