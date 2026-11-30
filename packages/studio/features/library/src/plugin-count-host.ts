import { type ServiceKey, serviceKey } from "@halonicjs/studio-shell";

/** How many plugins are added, and how many of them aren't trusted yet. */
export interface PluginCount {
  readonly total: number;
  readonly notTrusted: number;
}

/** The added plugins' count, for the Plugins row on a phone (P8). The app provides it where the agent host lists plugins. */
export interface PluginCountHost {
  /** @throws when the plugins can't be read; the row then shows no count (P9) */
  count(): Promise<PluginCount>;
}

/** The plugin count. Without it, the Plugins row has no count line. */
export const PluginCountHostService: ServiceKey<PluginCountHost> =
  serviceKey<PluginCountHost>("library.plugin-count");
