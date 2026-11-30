import type { CommandSpec } from "@halonicjs/app";
import { describe, expect, it } from "vitest";
import { HeadlessApp } from "./headless-app.ts";
import { NotPlainDataError, requirePlainData } from "./plain-data.ts";

interface Commands {
  "inbox.list": CommandSpec<void, unknown>;
}

interface Events {
  "inbox.changed": unknown;
}

function app(result: unknown): HeadlessApp<Commands, Events> {
  const booted = HeadlessApp.boot<Commands, Events>({ features: [] });
  booted.commands.register("inbox.list", () => result);
  return booted;
}

describe("requirePlainData", () => {
  it("lets plain data through", () => {
    expect(() => requirePlainData({ items: [{ id: "a", read: false }] })).not.toThrow();
  });

  it("names where a value stops being plain data", () => {
    expect(() => requirePlainData({ at: new Date(0) }, "The Inbox list")).toThrow(
      new NotPlainDataError(
        "The Inbox list is not plain data: $.at is a Date, not a plain object.",
      ),
    );
  });
});

describe("HeadlessApp and plain data", () => {
  it("returns a plain command result", async () => {
    await expect(app([{ id: "a" }]).send("inbox.list")).resolves.toEqual([{ id: "a" }]);
  });

  it("rejects a command result that isn't plain data", async () => {
    await expect(app({ open: () => {} }).send("inbox.list")).rejects.toThrow(
      'The result of the command "inbox.list" is not plain data: $.open is a function, which is not plain data.',
    );
  });

  it("refuses an event payload that isn't plain data, and doesn't record it", () => {
    const booted = app([]);
    expect(() => booted.events.emit("inbox.changed", new Map())).toThrow(NotPlainDataError);
    booted.events.emit("inbox.changed", { total: 0 });
    expect(booted.emitted()).toEqual([{ name: "inbox.changed", payload: { total: 0 } }]);
  });
});
