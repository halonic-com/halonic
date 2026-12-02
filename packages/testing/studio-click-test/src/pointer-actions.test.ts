import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clickActions } from "./pointer-actions.ts";
import { keys, openSession } from "./webdriver.ts";

const w3cName = "element-6066-11e4-a52e-4f735466cecf";
const pause = { type: "pause", duration: 0 };
const ontoE1 = {
  type: "pointerMove",
  origin: { [w3cName]: "e1", ELEMENT: "e1" },
  x: 0,
  y: 0,
  duration: 0,
};
const mouse = { type: "pointer", id: "mouse", parameters: { pointerType: "mouse" } };

const ctrlClickActions = {
  actions: [
    {
      type: "key",
      id: "keyboard",
      actions: [
        { type: "keyDown", value: keys.control },
        pause,
        pause,
        pause,
        { type: "keyUp", value: keys.control },
      ],
    },
    {
      ...mouse,
      actions: [
        pause,
        ontoE1,
        { type: "pointerDown", button: 0 },
        { type: "pointerUp", button: 0 },
        pause,
      ],
    },
  ],
};
const middleClickActions = {
  actions: [
    {
      ...mouse,
      actions: [ontoE1, { type: "pointerDown", button: 1 }, { type: "pointerUp", button: 1 }],
    },
  ],
};
const rightClickActions = {
  actions: [
    {
      ...mouse,
      actions: [ontoE1, { type: "pointerDown", button: 2 }, { type: "pointerUp", button: 2 }],
    },
  ],
};

/** One command the driver sent: its method, its path under the server and its JSON body. */
interface Sent {
  readonly method: string;
  readonly path: string;
  readonly body: unknown;
}

/**
 * A msedgedriver behind `fetch` that keeps each command: it opens session `s1`, finds element
 * `e1` for any XPath, or nothing when `finds` is false, refuses a post of actions when `acts` is
 * false, as when the element went stale before the move, and answers null to the rest.
 */
function driverServer(finds = true, acts = true): Sent[] {
  const sent: Sent[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const path = new URL(url).pathname;
    const body: unknown = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
    sent.push({ method: init.method ?? "GET", path, body });
    if (path === "/session") return Response.json({ value: { sessionId: "s1" } });
    if (path === "/session/s1/actions" && init.method === "POST" && !acts) {
      const value = { error: "stale element reference", message: "the element left the page" };
      return Response.json({ value }, { status: 404 });
    }
    if (path !== "/session/s1/element") return Response.json({ value: null });
    if (finds) return Response.json({ value: { [w3cName]: "e1" } });
    const value = { error: "no such element", message: "nothing for the XPath" };
    return Response.json({ value }, { status: 404 });
  });
  return sent;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

verifies("studio-click-test.pointer-clicks", () => {
  describe("clickActions", () => {
    it("holds Ctrl around a press of the main button on the element's middle", () => {
      expect(clickActions("e1", { button: 0, heldKeys: [keys.control] })).toEqual(ctrlClickActions);
    });

    it("presses the middle button with the mouse alone", () => {
      expect(clickActions("e1", { button: 1, heldKeys: [] })).toEqual(middleClickActions);
    });

    it("lets keys held together go in reverse order, tick for tick with the mouse", () => {
      const held = [keys.control, keys.shift];
      const [keyboard, pointer] = clickActions("e1", { button: 0, heldKeys: held }).actions;
      expect(keyboard?.actions).toEqual([
        { type: "keyDown", value: keys.control },
        { type: "keyDown", value: keys.shift },
        pause,
        pause,
        pause,
        { type: "keyUp", value: keys.shift },
        { type: "keyUp", value: keys.control },
      ]);
      expect(pointer?.actions).toHaveLength(7);
    });
  });

  describe("the driver", () => {
    it("Ctrl-clicks the element the XPath finds, then releases the actions", async () => {
      const sent = driverServer();
      const driver = await openSession("http://127.0.0.1:9515", "127.0.0.1:9222");
      await driver.ctrlClick("//nav//button");
      expect(sent.slice(1)).toEqual([
        {
          method: "POST",
          path: "/session/s1/element",
          body: { using: "xpath", value: "//nav//button" },
        },
        { method: "POST", path: "/session/s1/actions", body: ctrlClickActions },
        { method: "DELETE", path: "/session/s1/actions", body: undefined },
      ]);
    });

    it("middle-clicks the element the XPath finds, then releases the actions", async () => {
      const sent = driverServer();
      const driver = await openSession("http://127.0.0.1:9515", "127.0.0.1:9222");
      await driver.middleClick("//nav//button");
      expect(sent.slice(2)).toEqual([
        { method: "POST", path: "/session/s1/actions", body: middleClickActions },
        { method: "DELETE", path: "/session/s1/actions", body: undefined },
      ]);
    });

    it("right-clicks the element the XPath finds, then releases the actions", async () => {
      const sent = driverServer();
      const driver = await openSession("http://127.0.0.1:9515", "127.0.0.1:9222");
      await driver.rightClick("//nav//button");
      expect(sent.slice(2)).toEqual([
        { method: "POST", path: "/session/s1/actions", body: rightClickActions },
        { method: "DELETE", path: "/session/s1/actions", body: undefined },
      ]);
    });

    it("throws WebDriver's error and sends no actions when the XPath finds nothing", async () => {
      const sent = driverServer(false);
      const driver = await openSession("http://127.0.0.1:9515", "127.0.0.1:9222");
      await expect(driver.ctrlClick("//nav//button")).rejects.toThrow("no such element");
      await expect(driver.middleClick("//nav//button")).rejects.toThrow("no such element");
      expect(sent.map((command) => command.path)).not.toContain("/session/s1/actions");
    });

    it("releases the actions and throws WebDriver's error when it refuses them", async () => {
      const sent = driverServer(true, false);
      const driver = await openSession("http://127.0.0.1:9515", "127.0.0.1:9222");
      await expect(driver.ctrlClick("//nav//button")).rejects.toThrow("stale element reference");
      // Ctrl went down before the move was refused, so the release still follows the post.
      expect(sent.slice(2)).toEqual([
        { method: "POST", path: "/session/s1/actions", body: ctrlClickActions },
        { method: "DELETE", path: "/session/s1/actions", body: undefined },
      ]);
    });
  });
});
