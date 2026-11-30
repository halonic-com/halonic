// @vitest-environment jsdom
import { PresentationProvider } from "@halonicjs/studio-kit";
import type { WorkspaceContext } from "@halonicjs/studio-shell";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type LibraryItemsHost, LibraryItemsHostService } from "../library-items-host.ts";
import { pluginCountLine } from "../library-words.ts";
import { type PluginCountHost, PluginCountHostService } from "../plugin-count-host.ts";
import { LibraryPlaceInTab } from "../test-support/library-place-in-tab.tsx";
import { render, unmountAll } from "../test-support/render.tsx";

afterEach(unmountAll);

const items: LibraryItemsHost = {
  list: async () => ({ hubs: [] }),
  remove: async () => ({ undo: async () => {} }),
  readFile: async () => "",
  subscribe: () => () => {},
};

/** The Plugins row's text on a phone, with the plugin count `plugins` gives, if any. */
async function pluginsRow(plugins: PluginCountHost | undefined): Promise<string | null> {
  const provided = new Map<unknown, unknown>([[LibraryItemsHostService, items]]);
  if (plugins !== undefined) provided.set(PluginCountHostService, plugins);
  const services = {
    get: (key: unknown) => provided.get(key),
    find: (key: unknown) => provided.get(key),
  };
  const context = {
    services,
    openPlaceList: vi.fn(),
    openSettings: vi.fn(),
    settingsSections: [{ id: "plugins" }],
  } as unknown as WorkspaceContext;
  const page = render(
    <PresentationProvider presentation="phone">
      <LibraryPlaceInTab context={context} />
    </PresentationProvider>,
  );
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return page.querySelectorAll("li button")[4]?.textContent ?? null;
}

verifies("library.plugin-count", () => {
  describe("pluginCountLine", () => {
    it("says how many plugins there are, and how many aren't trusted yet", () => {
      expect(pluginCountLine(0)).toBe("No plugins yet");
      expect(pluginCountLine(1)).toBe("1 plugin");
      expect(pluginCountLine(2)).toBe("2 plugins");
      expect(pluginCountLine(2, 1)).toBe("2 plugins · 1 not trusted yet");
    });
  });

  describe("the Plugins row on a phone", () => {
    it("shows the count under Plugins", async () => {
      const plugins: PluginCountHost = { count: async () => ({ total: 2, notTrusted: 1 }) };

      expect(await pluginsRow(plugins)).toBe("Plugins2 plugins · 1 not trusted yet›");
    });

    it("shows no line when the app gives no plugin count", async () => {
      expect(await pluginsRow(undefined)).toBe("Plugins›");
    });

    it("shows no line when the count can't be read", async () => {
      const plugins: PluginCountHost = { count: async () => Promise.reject(new Error("404")) };

      expect(await pluginsRow(plugins)).toBe("Plugins›");
    });
  });
});
