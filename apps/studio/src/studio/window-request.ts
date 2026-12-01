import type { TauriIpc } from "@halonicjs/studio-services";

/**
 * What the shell kept for this window's page to take once on start (`studio.focused-app-window`,
 * HAL-22569): the workspace Studio's window opened an app window on, or the item an app window
 * sent Studio's window. Empty when the shell kept nothing.
 */
export interface WindowRequest {
  /** For an app window: the location of the workspace to open. */
  readonly workspace?: string;
  /** For Studio's window: the item of another sub-app to open in its active tab. */
  readonly item?: string;
}

/**
 * Takes what the shell kept for this window through `take_window_request`, once. A shell that
 * can't answer leaves the window as it would open without it, saying why in the console.
 */
export async function takeWindowRequest(ipc: TauriIpc): Promise<WindowRequest> {
  try {
    return parseWindowRequest(await ipc.invoke("take_window_request"));
  } catch (error) {
    console.error("This window couldn't take what it was opened for:", error);
    return {};
  }
}

/** The request in the shell's answer, `{ workspace }` or `{ item }`; anything else is empty. */
export function parseWindowRequest(raw: unknown): WindowRequest {
  if (typeof raw !== "object" || raw === null) return {};
  const workspace: unknown = Reflect.get(raw, "workspace");
  if (typeof workspace === "string" && workspace !== "") return { workspace };
  const item: unknown = Reflect.get(raw, "item");
  if (typeof item === "string" && item !== "") return { item };
  return {};
}
