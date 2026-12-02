import { type Presentation, usePresentation } from "@halonicjs/studio-kit";
import { createContext, useContext } from "react";
import type { StudioHost } from "../engine/engine-words.ts";
import { useStudioHost } from "../engine/studio-host-context.ts";

/**
 * Whether the page is drawn in a sub-app's own window (`shell.rail-entry-window`), which has no
 * phone top bar to name it. Set by the window; Studio's window leaves it `false`.
 */
export const OwnWindowContext = createContext(false);

/**
 * Whether a sub-app's own window on `host` runs edge to edge, with no frame or panel: on the served
 * page at phone width, as a shortcut to it shows on a phone (`shell.phone-shortcut`). The desktop
 * app's own windows keep their frame at every width (`shell.focused-apps`).
 */
export function edgeToEdgeOf(host: StudioHost, presentation: Presentation): boolean {
  return presentation === "phone" && host !== "desktop-app";
}

/**
 * Whether a phone's top bar names the page, so its own heading is for screen readers only: on a
 * phone, except in a sub-app's own window on the served page, which has no top bar
 * (`shell.phone-shortcut`).
 */
export function useTopBarNamesPage(phone: boolean): boolean {
  const ownWindow = useContext(OwnWindowContext);
  const edgeToEdge = edgeToEdgeOf(useStudioHost(), usePresentation());
  return phone && !(ownWindow && edgeToEdge);
}
