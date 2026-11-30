import type { ListChange } from "@halonicjs/app";
import { modulesLoadedBy, rendererModules } from "@halonicjs/testing-headless-app";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it } from "vitest";
import { MessengerListsService, MessengerService } from "./api.ts";
import type { ListedRow } from "./messenger-lists.ts";
import { type BootedMessenger, bootMessenger } from "./test-support/headless-messenger.spec.ts";

const scenario = new URL("./test-support/headless-messenger.spec.ts", import.meta.url);

let booted: BootedMessenger | undefined;

afterEach(async () => {
  await booted?.stop();
  booted = undefined;
});

/** The Messenger booted headless, stopped after each test. */
function boot(): BootedMessenger {
  booted = bootMessenger();
  return booted;
}

/** The next change of the list the app emits. */
function nextChange({ app }: BootedMessenger): Promise<ListChange<ListedRow>> {
  return new Promise((resolve) => {
    const stop = app.events.on("messenger.rows-changed", (change) => {
      stop();
      resolve(change);
    });
  });
}

verifies("messenger.headless", () => {
  it("sends a message through the app's commands", async () => {
    const { app, messaging, chats } = boot();
    const mara = chats[1]?.id ?? "";

    const sent = await app.send("messenger.send", { conversation: mara, text: "On it" });

    expect(sent).toMatchObject({ outcome: "sent", message: { body: "On it" } });
    expect((await messaging.listMessages(mara)).map((message) => message.body)).toEqual(["On it"]);
  });

  it("sets a chat's read mark, so it counts no unread message", async () => {
    const { app, chats } = boot();
    const chief = chats[0]?.id ?? "";
    const messenger = app.service(MessengerService);
    const unread = async () => {
      const row = (await messenger.rows()).find((each) => each.conversation.id === chief);
      return row === undefined ? undefined : messenger.unreadCount(row);
    };
    expect(await unread()).toBe(1);

    expect(await app.send("messenger.mark-read", { conversation: chief })).toEqual({ unread: 0 });
    expect(await unread()).toBe(0);
  });

  it("pins a chat, first among the pins", async () => {
    const { app, chats } = boot();
    const [chief, mara] = chats;

    await app.send("messenger.pin", { conversation: chief?.id ?? "" });
    const pinned = await app.send("messenger.pin", { conversation: mara?.id ?? "" });

    expect(pinned.map((pin) => pin.conversation)).toEqual([mara?.id, chief?.id]);
  });

  it("reads one range of the list, newest first", async () => {
    const { app, chats } = boot();
    const [, mara, iris] = chats;

    const page = await app.send("messenger.rows", { from: "index", start: 1, count: 1 });

    expect(page.items.map((row) => row.conversation.id)).toEqual([mara?.id]);
    expect(page).toMatchObject({ start: 1, total: 3 });
    const older = await app.send("messenger.rows", {
      from: "older",
      cursor: page.older ?? "",
      count: 5,
    });
    expect(older.items.map((row) => row.conversation.id)).toEqual([iris?.id]);
  });

  it("reads one range of a chat's messages, the newest first", async () => {
    const { app, messaging, chats } = boot();
    const iris = chats[2]?.id ?? "";
    for (const body of ["One", "Two", "Three"]) messaging.addMessage(iris, { body });

    const page = await app
      .service(MessengerListsService)
      .messages(iris, { from: "index", start: 0, count: 2 });

    expect(page.items.map((message) => message.body)).toEqual(["Three", "Two"]);
    expect(page).toMatchObject({ start: 0, total: 3 });
  });

  it("tells how the list changed by id, not the whole list again", async () => {
    const messenger = boot();
    const { messaging, chats } = messenger;
    const iris = chats[2];
    // The first read lists every chat as added; the change after it is the one under test.
    await nextChange(messenger);
    const changed = nextChange(messenger);

    messaging.addMessage(iris?.id ?? "", { body: "Done." });

    const change = await changed;
    expect(change.removed).toEqual([JSON.stringify([iris?.source, iris?.id])]);
    expect(change.added.map(({ index, item }) => [index, item.conversation.id])).toEqual([
      [0, iris?.id],
    ]);
    expect(change.updated).toEqual([]);
    expect(change.total).toBe(3);
  });

  it("boots and runs in a fresh Node with no React or React DOM loaded", async () => {
    const loaded = await modulesLoadedBy(scenario);

    expect(loaded.some((url) => url.includes("/features/messenger/src/feature.ts"))).toBe(true);
    expect(rendererModules(loaded)).toEqual([]);
  }, 30_000);
});
