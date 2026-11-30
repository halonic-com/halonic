import { parse } from "@halonicjs/schema-kit";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { commandReply, type EventEnvelope, eventEnvelope } from "./boundary-schema.ts";
import { CommandBus, type CommandSpec } from "./command-bus.ts";
import { EventBus } from "./event-bus.ts";
import { tickEventOf } from "./routine-tick-result.ts";
import { WorkspaceScope } from "./workspace-scope.ts";

interface TestCommands {
  greet: CommandSpec<string, string>;
  fail: CommandSpec<void, never>;
  "seen.list": CommandSpec<void, Map<string, number>>;
}

function greetingBus(): CommandBus<TestCommands> {
  const bus = new CommandBus<TestCommands>();
  bus.register("greet", (name) => `Hello ${name}`);
  bus.register("fail", () => {
    throw new RangeError("too far");
  });
  bus.register("seen.list", () => new Map());
  return bus;
}

verifies("app.boundary", () => {
  it("answers a command message with its result and the message's id", async () => {
    const reply = await greetingBus().call({ id: "1", command: "greet", args: "Ada" });
    expect(reply).toEqual({ id: "1", ok: true, result: "Hello Ada" });
    expect(parse(commandReply, reply).ok).toBe(true);
  });

  it("answers an unknown command with a CommandError instead of rejecting", async () => {
    const reply = await greetingBus().call({ id: "2", command: "save" });
    expect(reply).toEqual({
      id: "2",
      ok: false,
      error: { name: "CommandError", message: 'No handler for the command "save".' },
    });
  });

  it("answers a handler's error with its name and message", async () => {
    const reply = await greetingBus().call({ id: "3", command: "fail" });
    expect(reply).toEqual({
      id: "3",
      ok: false,
      error: { name: "RangeError", message: "too far" },
    });
    expect(parse(commandReply, reply).ok).toBe(true);
  });

  it("refuses a result a client can't receive, naming what isn't plain data", async () => {
    const reply = await greetingBus().call({ id: "4", command: "seen.list" });
    expect(reply).toMatchObject({ id: "4", ok: false, error: { name: "CommandError" } });
    expect(reply.ok === false && reply.error.message).toContain("$ is a Map, not a plain object.");
  });

  it("streams every event as a numbered envelope until unsubscribed", () => {
    const bus = new EventBus<{ saved: { path: string }; closed: undefined }>(() => {}, "w");
    const envelopes: EventEnvelope[] = [];
    const unsubscribe = bus.subscribe((envelope) => envelopes.push(envelope));
    bus.emit("saved", { path: "a.yaml" });
    bus.emit("closed", undefined);
    unsubscribe();
    unsubscribe();
    bus.emit("saved", { path: "b.yaml" });
    expect(envelopes).toEqual([
      { id: "w:1", seq: 1, event: "saved", payload: { path: "a.yaml" } },
      { id: "w:2", seq: 2, event: "closed", payload: undefined },
    ]);
    expect(envelopes.every((envelope) => parse(eventEnvelope, envelope).ok)).toBe(true);
  });

  it("sends the envelope after the event's own listeners, and keeps counting when one throws", () => {
    const errors: string[] = [];
    const bus = new EventBus<{ saved: undefined }>((_error, name) => errors.push(name));
    const calls: string[] = [];
    bus.on("saved", () => calls.push("listener"));
    bus.subscribe(({ seq }) => {
      calls.push(`stream ${seq}`);
      throw new Error("faulty client");
    });
    bus.emit("saved", undefined);
    bus.emit("saved", undefined);
    expect(calls).toEqual(["listener", "stream 1", "listener", "stream 2"]);
    expect(errors).toEqual(["saved", "saved"]);
  });

  it("streams a workspace's events with ids that start with its location", async () => {
    const scope = new WorkspaceScope({ location: "acme", onListenerError: () => {} });
    const envelopes: EventEnvelope[] = [];
    scope.events.subscribe((envelope) => envelopes.push(envelope));
    scope.events.emit("files.saved", { paths: ["agents/a.yaml"] });
    await scope.close();
    expect(envelopes.map(({ id, event }) => [id, event])).toEqual([
      ["acme:1", "files.saved"],
      ["acme:2", "workspace.closing"],
    ]);
  });

  it("sends a routine tick's errors as their name and message", () => {
    const tick = tickEventOf(
      {
        started: [],
        failed: [{ key: "p/broken", at: "2026-11-03T08:00:00.000Z", error: new TypeError("gone") }],
        lastRunNotSaved: [],
        queued: [],
        skipped: [],
        refusedLoops: [],
        unavailable: [],
        skipsSaved: [],
        skipsNotSaved: [{ key: "p/full", error: new Error("disk full") }],
      },
      "2026-11-03T08:00:20.000Z",
    );
    expect(tick).toMatchObject({
      at: "2026-11-03T08:00:20.000Z",
      failed: [{ key: "p/broken", error: { name: "TypeError", message: "gone" } }],
      skipsNotSaved: [{ key: "p/full", error: { name: "Error", message: "disk full" } }],
    });
    expect(structuredClone(tick)).toEqual(tick);
  });

  it("throws both errors when a listener and a stream subscriber throw on a bus without a handler", () => {
    const bus = new EventBus<{ saved: undefined }>();
    const envelopes: number[] = [];
    bus.on("saved", () => {
      throw new Error("faulty listener");
    });
    bus.subscribe(({ seq }) => {
      envelopes.push(seq);
      throw new Error("faulty client");
    });
    let thrown: unknown;
    try {
      bus.emit("saved", undefined);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(AggregateError);
    expect((thrown as AggregateError).errors.map((error: Error) => error.message)).toEqual([
      "faulty listener",
      "faulty client",
    ]);
    expect(envelopes).toEqual([1]);
  });

  it("throws a listener's own error, and still streams the envelope, on a bus without a handler", () => {
    const bus = new EventBus<{ saved: undefined }>();
    const envelopes: number[] = [];
    bus.on("saved", () => {
      throw new RangeError("faulty listener");
    });
    bus.subscribe(({ seq }) => envelopes.push(seq));
    expect(() => bus.emit("saved", undefined)).toThrow(new RangeError("faulty listener"));
    expect(envelopes).toEqual([1]);
  });

  it("keeps envelope ids unique when a workspace is closed and opened again with a new open id", async () => {
    const ids: string[] = [];
    for (const openId of ["first", "second"]) {
      const scope = new WorkspaceScope({ location: "acme", onListenerError: () => {}, openId });
      scope.events.subscribe(({ id }) => ids.push(id));
      scope.events.emit("files.saved", { paths: ["agents/a.yaml"] });
      await scope.close();
    }
    expect(ids).toEqual(["acme#first:1", "acme#first:2", "acme#second:1", "acme#second:2"]);
  });
});
