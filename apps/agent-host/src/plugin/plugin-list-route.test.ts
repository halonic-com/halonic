import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type HostServer, startHostServer } from "../server/host-server.ts";
import { randomLaunchToken } from "../server/launch-token.ts";
import {
  makePluginsFolder,
  put,
  removePluginsFolder,
  setup,
} from "./host-plugin-backends.test-helper.ts";
import { type ListedPlugin, listPlugins, pluginListRoute } from "./plugin-list-route.ts";

const token = randomLaunchToken();

let server: HostServer | undefined;

beforeEach(makePluginsFolder);
afterEach(async () => {
  await server?.close();
  server = undefined;
  await removePluginsFolder();
});

async function ask(
  list: () => Promise<readonly ListedPlugin[]>,
  authorization = `Bearer ${token}`,
) {
  const logged: string[] = [];
  server = await startHostServer(token, [pluginListRoute(list, (text) => logged.push(text))]);
  const response = await fetch(`${server.url}/v1/plugins/list`, { headers: { authorization } });
  return { status: response.status, body: (await response.json()) as unknown, logged };
}

verifies("agent-host.plugin-list", () => {
  describe("listPlugins", () => {
    it("lists a trusted plugin as trusted", async () => {
      const { machine } = await setup({ trusted: true });

      expect(await listPlugins(machine)).toEqual([{ id: "acme", trusted: true }]);
    });

    it("lists a plugin nobody trusted, and one that can't be read, as not trusted", async () => {
      const { machine } = await setup({ trusted: false });
      await put({ "zeta/plugin.yaml": "not: a plugin\n", "notes.txt": "not a plugin folder\n" });

      expect(await listPlugins(machine)).toEqual([
        { id: "acme", trusted: false },
        { id: "zeta", trusted: false },
      ]);
    });

    it("lists a plugin whose files changed since it was trusted as not trusted", async () => {
      const { machine } = await setup({ trusted: true });
      await put({ "acme/backend/index.js": "export default { changed: true };\n" });

      expect(await listPlugins(machine)).toEqual([{ id: "acme", trusted: false }]);
    });

    it("lists no plugins when the plugins folder isn't there yet", async () => {
      const { machine } = await setup({ trusted: false });
      await removePluginsFolder();

      expect(await listPlugins(machine)).toEqual([]);
    });
  });

  describe("GET /v1/plugins/list", () => {
    it("answers the ids and trust only", async () => {
      const answer = await ask(async () => [
        { id: "acme", trusted: true },
        { id: "zeta", trusted: false },
      ]);

      expect(answer.status).toBe(200);
      expect(answer.body).toEqual({
        plugins: [
          { id: "acme", trusted: true },
          { id: "zeta", trusted: false },
        ],
      });
    });

    it("answers 500 with no reason, and logs only the error's name, when the list fails", async () => {
      const answer = await ask(async () => {
        throw new Error("EACCES: permission denied, scandir '/private/plugins'");
      });

      expect(answer.status).toBe(500);
      expect(JSON.stringify(answer.body)).not.toContain("private");
      expect(answer.logged).toEqual(["The agent host could not list the plugins (Error).\n"]);
    });

    it("answers 401 without the launch token", async () => {
      expect((await ask(async () => [], "Bearer wrong")).status).toBe(401);
    });
  });
});
