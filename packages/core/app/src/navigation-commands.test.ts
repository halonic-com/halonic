import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import type { CommandReply } from "./boundary-schema.ts";
import { CommandError } from "./command-bus.ts";
import { type NavigationState, navigationAt } from "./navigation.ts";
import { type NavigationHolder, registerNavigationCommands } from "./navigation-commands.ts";
import { RouteTable } from "./route-table.ts";
import { WorkspaceScope } from "./workspace-scope.ts";

/** A workspace with an Inbox view and the navigation commands on one tab's history. */
function navigableWorkspace() {
  const scope = new WorkspaceScope({
    location: "acme",
    onListenerError: (error) => {
      throw error;
    },
  });
  const routes = new RouteTable();
  routes.add({ view: "inbox", params: ["item"] });
  let tab: NavigationState = navigationAt({ view: "inbox", params: {} });
  const holder: NavigationHolder = {
    read: () => tab,
    write: (next) => {
      tab = next;
    },
  };
  const unregister = registerNavigationCommands(scope, routes, holder);
  const changes: unknown[] = [];
  scope.events.on("nav.changed", (view) => changes.push(view));
  let id = 0;
  // Through the plain-data boundary, as a renderer in another process sends them.
  const send = (command: string, args?: unknown): Promise<CommandReply> => {
    id += 1;
    return scope.commands.call({ id: String(id), command, args: args as never });
  };
  return { scope, routes, holder, send, changes, unregister, tab: () => tab };
}

verifies("app.navigation-routes", () => {
  describe("the navigation commands", () => {
    it("goes from the Inbox to an item and back, read by nav.current", async () => {
      const { send, changes } = navigableWorkspace();
      await send("nav.go", { route: "inbox" });
      await send("nav.go", { route: "inbox?item=run-7" });
      await send("nav.back");
      expect(await send("nav.current")).toEqual({
        id: "4",
        ok: true,
        result: { route: { view: "inbox", params: {} }, canGoBack: false, canGoForward: true },
      });
      expect(changes).toEqual([
        {
          route: { view: "inbox", params: { item: "run-7" } },
          canGoBack: true,
          canGoForward: false,
        },
        { route: { view: "inbox", params: {} }, canGoBack: false, canGoForward: true },
      ]);
    });

    it("goes forward again, and replaces the current route when asked", async () => {
      const { send, tab } = navigableWorkspace();
      await send("nav.go", { route: "inbox?item=a" });
      await send("nav.back");
      const forward = await send("nav.forward");
      expect(forward.ok && forward.result).toMatchObject({ route: { params: { item: "a" } } });
      await send("nav.go", { route: "inbox?item=b", replace: true });
      expect(tab().entries).toEqual([
        { view: "inbox", params: {} },
        { view: "inbox", params: { item: "b" } },
      ]);
    });

    it("sends no nav.changed when a move changes nothing", async () => {
      const { send, changes } = navigableWorkspace();
      await send("nav.back");
      await send("nav.forward");
      await send("nav.go", { route: "inbox" });
      expect(changes).toEqual([]);
    });

    it.each([
      [{ route: "settings" }, "unknown-view"],
      [{ route: "inbox?step=1" }, "unknown-param"],
      [{ route: "inbox?item=a&item=b" }, "duplicate-param"],
      [{ route: "" }, "empty-view"],
      [{ route: 7 }, "bad-request"],
      [{ route: "inbox", replace: "yes" }, "bad-request"],
      [undefined, "bad-request"],
    ])("answers %j with the problem %s and leaves the history alone", async (args, kind) => {
      const { send, tab, changes } = navigableWorkspace();
      const before = tab();
      const reply = await send("nav.go", args);
      expect(reply).toMatchObject({ ok: true, result: { ok: false, error: { kind } } });
      expect(tab()).toBe(before);
      expect(changes).toEqual([]);
    });

    it("refuses a second registration and leaves the first one working", async () => {
      const { scope, routes, holder, send } = navigableWorkspace();
      expect(() => registerNavigationCommands(scope, routes, holder)).toThrow(CommandError);
      expect(await send("nav.current")).toMatchObject({ ok: true });
    });

    it("removes every handler with the function it returned", async () => {
      const { scope, unregister } = navigableWorkspace();
      unregister();
      for (const command of ["nav.go", "nav.back", "nav.forward", "nav.current"] as const) {
        expect(scope.commands.has(command)).toBe(false);
      }
    });
  });
});
