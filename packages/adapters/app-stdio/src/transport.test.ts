import { PassThrough } from "node:stream";
import { CommandBus, type CommandSpec, EventBus, type EventEnvelope } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { AppConnectionClosed, connectApp } from "./connect.ts";
import { serveApp } from "./serve.ts";

interface Commands {
  greet: CommandSpec<string, string>;
  save: CommandSpec<void, number>;
}

interface Events {
  "files.saved": { paths: string[] };
}

/** An app served over two in-memory pipes, with a client on the other end. */
function connected() {
  const toApp = new PassThrough();
  const toClient = new PassThrough();
  const commands = new CommandBus<Commands>();
  const events = new EventBus<Events>(() => {}, "acme");
  commands.register("greet", (name) => `Hello ${name}`);
  commands.register("save", () => {
    events.emit("files.saved", { paths: ["a.yaml"] });
    return 1;
  });
  const served = serveApp({ app: { commands, events }, input: toApp, output: toClient });
  const client = connectApp({ input: toClient, output: toApp });
  return { client, events, served, toApp, toClient };
}

/** Lets the pipes deliver what was written. */
function delivered(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

verifies("app-stdio.transport", () => {
  it("answers a call with the command's reply and the call's id", async () => {
    const { client } = connected();
    await expect(client.call("greet", "Ada")).resolves.toEqual({
      id: "1",
      ok: true,
      result: "Hello Ada",
    });
    await expect(client.call("missing")).resolves.toMatchObject({
      id: "2",
      ok: false,
      error: { name: "CommandError" },
    });
  });

  it("streams events while subscribed, in order, and none after unsubscribing", async () => {
    const { client, events } = connected();
    const received: EventEnvelope[] = [];
    const unsubscribe = client.subscribe((envelope) => received.push(envelope));
    await delivered();
    await client.call("save");
    events.emit("files.saved", { paths: ["b.yaml"] });
    await delivered();
    unsubscribe();
    unsubscribe();
    await delivered();
    events.emit("files.saved", { paths: ["c.yaml"] });
    await delivered();
    expect(received).toEqual([
      { id: "acme:1", seq: 1, event: "files.saved", payload: { paths: ["a.yaml"] } },
      { id: "acme:2", seq: 2, event: "files.saved", payload: { paths: ["b.yaml"] } },
    ]);
  });

  it("refuses a line that isn't a frame and still answers the next call", async () => {
    const { client, toApp } = connected();
    toApp.write("not json\n");
    toApp.write(`${JSON.stringify({ kind: "dance" })}\n`);
    await expect(client.call("greet", "Ada")).resolves.toMatchObject({ ok: true });
    expect(client.problems).toEqual([
      "A line wasn't JSON: not json",
      expect.stringContaining("A line isn't a frame:"),
    ]);
  });

  it("keeps a line from the app it can't read as a problem", async () => {
    const { client, toClient } = connected();
    toClient.write("{ broken\n");
    await expect(client.call("greet", "Ada")).resolves.toMatchObject({ ok: true });
    expect(client.problems).toEqual(["A line wasn't JSON: { broken"]);
  });

  it("rejects waiting calls with AppConnectionClosed when the app's output ends", async () => {
    const { client, toApp, toClient } = connected();
    toApp.pause();
    const waiting = client.call("greet", "Ada");
    toClient.end();
    await expect(waiting).rejects.toThrow(AppConnectionClosed);
    await expect(client.call("greet", "Bo")).rejects.toThrow(AppConnectionClosed);
  });

  it("stops the stream when the client closes, and the server's input ends", async () => {
    const { client, events, served } = connected();
    const received: EventEnvelope[] = [];
    client.subscribe((envelope) => received.push(envelope));
    await delivered();
    client.close();
    await served.ended;
    events.emit("files.saved", { paths: ["late.yaml"] });
    await delivered();
    expect(received).toEqual([]);
  });
});
