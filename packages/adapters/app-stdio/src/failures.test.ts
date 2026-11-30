import { PassThrough } from "node:stream";
import { CommandBus, type CommandSpec, EventBus, type EventEnvelope } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { AppConnectionClosed, connectApp } from "./connect.ts";
import { serveApp } from "./serve.ts";

interface Commands {
  greet: CommandSpec<string, string>;
  slow: CommandSpec<void, string>;
}

interface Events {
  "files.saved": { paths: string[] };
}

/** An app served over two in-memory pipes, with a client on the other end and a command that waits. */
function connected(onListenerError?: (error: unknown) => void) {
  const toApp = new PassThrough();
  const toClient = new PassThrough();
  const commands = new CommandBus<Commands>();
  const events = new EventBus<Events>(() => {}, "acme");
  let finishSlow: (result: string) => void = () => {};
  commands.register("greet", (name) => `Hello ${name}`);
  commands.register(
    "slow",
    () =>
      new Promise<string>((resolve) => {
        finishSlow = resolve;
      }),
  );
  const served = serveApp({ app: { commands, events }, input: toApp, output: toClient });
  const client = connectApp({
    input: toClient,
    output: toApp,
    ...(onListenerError === undefined ? {} : { onListenerError }),
  });
  return {
    client,
    events,
    served,
    toApp,
    toClient,
    finishSlow: (result: string) => finishSlow(result),
  };
}

/** Lets the pipes deliver what was written. */
function delivered(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

verifies("app-stdio.transport", () => {
  it("ends both sides, without crashing, when the pipe from the app to the client fails", async () => {
    const { client, served, toClient, finishSlow } = connected();
    const waiting = client.call("slow");
    await delivered();
    toClient.destroy(new Error("broken pipe"));
    await expect(waiting).rejects.toThrow(AppConnectionClosed);
    await expect(served.ended).resolves.toEqual(new Error("broken pipe"));
    // The reply of the command that was still running is not written to the failed pipe.
    finishSlow("late");
    await delivered();
    expect(client.problems).toContain("Reading from the app failed: broken pipe");
    await expect(client.call("greet", "Ada")).rejects.toThrow(AppConnectionClosed);
  });

  it("ends the app's connection with the error when the client's frames fail to arrive", async () => {
    const { served, toApp } = connected();
    toApp.destroy(new Error("connection reset"));
    await expect(served.ended).resolves.toEqual(new Error("connection reset"));
  });

  it("gives AppConnectionClosed the error kind unavailable", () => {
    expect(new AppConnectionClosed("closed").kind).toBe("unavailable");
  });

  it("writes nothing and throws nothing when a listener subscribes after close", async () => {
    const { client, toApp } = connected();
    const written: string[] = [];
    toApp.on("data", (chunk: Buffer) => written.push(chunk.toString()));
    client.close();
    expect(() => client.subscribe(() => {})()).not.toThrow();
    await delivered();
    expect(written).toEqual([]);
  });

  it("passes a listener's error on and keeps the other listeners and the connection going", async () => {
    const errors: unknown[] = [];
    const { client, events } = connected((error) => errors.push(error));
    const received: EventEnvelope[] = [];
    client.subscribe(() => {
      throw new Error("faulty screen");
    });
    client.subscribe((envelope) => received.push(envelope));
    await delivered();
    events.emit("files.saved", { paths: ["a.yaml"] });
    events.emit("files.saved", { paths: ["b.yaml"] });
    await expect(client.call("greet", "Ada")).resolves.toMatchObject({ ok: true });
    expect(received.map(({ seq }) => seq)).toEqual([1, 2]);
    expect(errors).toEqual([new Error("faulty screen"), new Error("faulty screen")]);
  });

  it("keeps a listener's error as a problem without onListenerError", async () => {
    const { client, events } = connected();
    client.subscribe(() => {
      throw new Error("faulty screen");
    });
    await delivered();
    events.emit("files.saved", { paths: [] });
    await expect(client.call("greet", "Ada")).resolves.toMatchObject({ ok: true });
    expect(client.problems).toEqual(["An event listener threw: Error: faulty screen"]);
  });

  it("keeps the stream for the other listener when one of two leaves", async () => {
    const { client, events } = connected();
    const first: number[] = [];
    const second: number[] = [];
    const leave = client.subscribe(({ seq }) => first.push(seq));
    client.subscribe(({ seq }) => second.push(seq));
    await delivered();
    leave();
    await delivered();
    events.emit("files.saved", { paths: [] });
    await delivered();
    expect(first).toEqual([]);
    expect(second).toEqual([1]);
  });

  it("keeps the newest 100 problems and counts the dropped ones", async () => {
    const { client, toClient } = connected();
    for (let line = 1; line <= 105; line += 1) {
      toClient.write(`stray ${line}\n`);
    }
    await expect(client.call("greet", "Ada")).resolves.toMatchObject({ ok: true });
    expect(client.problems).toHaveLength(100);
    expect(client.problems[0]).toBe("A line wasn't JSON: stray 6");
    expect(client.droppedProblems).toBe(5);
  });
});
