import type { AiChats } from "@halonicjs/studio-feature-assistant/api";
import type { WorkspaceContext } from "@halonicjs/studio-shell";
import { useSyncExternalStore } from "react";
import { homePinsIn, type PinState } from "../chat-pins.ts";

const noPins: PinState = { pins: [], fullInList: false };
const noChange = () => () => {};

/** The folder's pins as they change (`home.pinned-chats`); none without the Assistant. */
export function useHomePins(chats: AiChats | undefined, context: WorkspaceContext): PinState {
  const store = chats === undefined ? undefined : homePinsIn(chats, context);
  return useSyncExternalStore(store?.subscribe ?? noChange, store?.snapshot ?? (() => noPins));
}
