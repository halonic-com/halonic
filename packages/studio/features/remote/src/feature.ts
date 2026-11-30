import { hostSettingsKey } from "@halonicjs/app";
import type { WorkspaceContext } from "@halonicjs/studio-shell";
// The React-free entry point, so the feature boots without screens.
import { defineFeature } from "@halonicjs/studio-shell/feature";
import { KeepAwakeService, RemoteControlService, RemotePhonesService } from "./api.ts";
import { RemotePhones } from "./remote-phones.ts";
import { followRemote, remoteNow } from "./remote-state.ts";
import { DESCRIPTION, summary } from "./settings/remote-text.ts";

/**
 * Remote: Settings › Remote, where a person lets phones reach this computer, pairs them and
 * revokes them, and the status bar item that says how remote is doing. Both show only while
 * the host's `RemoteControl` says remote is available, which stays false until the gateway
 * passes its attack suite (build plan decision 19). On the desktop it also keeps the computer
 * awake while remote is on and it's plugged in, when the person turned that on (`remote.keep-awake`),
 * and offers the paired phones by range as `RemotePhonesService` (`remote.phones-ranged`).
 */
export const remoteFeature = defineFeature({
  id: "remote",
  title: "Remote",
  wants: [RemoteControlService, hostSettingsKey, KeepAwakeService],
  provides: [RemotePhonesService],
  register(studio) {
    // Built only when read, so a Studio without a `RemoteControl` still starts.
    studio.services.provide(
      RemotePhonesService,
      (services) => new RemotePhones(services.get(RemoteControlService)),
    );
    studio.settings.add({
      id: "remote",
      title: "Remote",
      scope: "host",
      group: "connections",
      order: 35,
      icon: "remote",
      description: DESCRIPTION,
      summary: remoteSummary,
      available: remoteAvailable,
      view: "RemoteSection",
      load: () => import("./settings/remote-section.tsx"),
    });
    studio.statusBar.add({
      id: "remote.status",
      order: 200,
      view: "RemoteStatusItem",
      load: () => import("./status/remote-status-item.tsx"),
    });
    studio.dialogs.add({
      id: "remote.keep-awake",
      order: 200,
      view: "KeepAwakeFollower",
      load: () => import("./keep-awake/keep-awake-follower.tsx"),
    });
  },
});

/** Follows the host's `available`; without a `RemoteControl` the section never shows. */
export function remoteAvailable(
  context: WorkspaceContext,
  set: (available: boolean) => void,
): () => void {
  const remote = context.services.find(RemoteControlService);
  if (remote === undefined) return () => undefined;
  return followRemote(remote, (state) => set(state.available));
}

/** The phone list's line under Remote: "Off", or "On · 2 phones". */
export async function remoteSummary(context: WorkspaceContext): Promise<string | undefined> {
  const remote = context.services.find(RemoteControlService);
  if (remote === undefined) return undefined;
  const state = await remoteNow(remote);
  return summary(state.on, state.phones.length);
}
