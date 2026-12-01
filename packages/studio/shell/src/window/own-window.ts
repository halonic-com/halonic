import { createContext, useContext } from "react";

/**
 * Whether the page is drawn in a sub-app's own window (`shell.rail-entry-window`), which has no
 * phone top bar to name it. Set by the window; Studio's window leaves it `false`.
 */
export const OwnWindowContext = createContext(false);

/**
 * Whether a phone's top bar names the page, so its own heading is for screen readers only: on a
 * phone, but not in a sub-app's own window, as a shortcut to it shows on a phone
 * (`shell.phone-shortcut`).
 */
export function useTopBarNamesPage(phone: boolean): boolean {
  const ownWindow = useContext(OwnWindowContext);
  return phone && !ownWindow;
}
