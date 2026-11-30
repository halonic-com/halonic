import { checkPluginTrustNow, type PluginStartTrustOptions } from "@halonicjs/app";
import { type HostRoute, sendError, sendJson } from "../server/host-server.ts";

/** One added plugin as the list gives it: its id, and whether a person trusts what is in its folder now. */
export interface ListedPlugin {
  readonly id: string;
  readonly trusted: boolean;
}

/**
 * Every plugin folder in the profile, sorted by id, each with whether its
 * trust covers what is in it now. A plugin that can't be read or checked, or
 * changed since it was trusted, isn't trusted. No plugins folder yet is no
 * plugins.
 *
 * @throws when the plugins folder is there but can't be listed
 */
export async function listPlugins(options: PluginStartTrustOptions): Promise<ListedPlugin[]> {
  const top = await options.plugins
    .entries(undefined, { recursive: false })
    .catch((error: unknown) => {
      if (isMissing(error)) return [];
      throw error;
    });
  const ids = top
    .filter((entry) => entry.kind === "folder")
    .map((entry) => entry.path)
    .sort();
  return await Promise.all(
    ids.map(async (id) => ({ id, trusted: (await checkPluginTrustNow(options, id)).ok })),
  );
}

/**
 * `GET /v1/plugins/list`: the added plugins, `{ plugins: [{ id, trusted }] }`,
 * so the Library on a phone can say how many there are and how many aren't
 * trusted yet (P8 on HAL-11945). Read-only: no path, no manifest, and nothing
 * starts. A plugins folder that can't be listed answers 500 with no reason.
 */
export function pluginListRoute(
  list: () => Promise<readonly ListedPlugin[]>,
  log: (text: string) => void,
): HostRoute {
  return {
    method: "GET",
    path: "/v1/plugins/list",
    handle: async (_request, response) => {
      try {
        sendJson(response, 200, { plugins: await list() });
      } catch (error) {
        log(`The agent host could not list the plugins (${errorName(error)}).\n`);
        sendError(response, 500, "plugin_list_failed", "The agent host couldn't list the plugins.");
      }
    },
  };
}

function isMissing(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "Error";
}
