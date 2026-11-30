import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { connectApp } from "@halonicjs/adapter-app-stdio";
import type { EventEnvelope } from "@halonicjs/app";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { run as runOverview } from "./overview-scenario.ts";

const server = fileURLToPath(new URL("./overview-server.ts", import.meta.url));

verifies("app-stdio.transport", () => {
  it("drives the headless Overview in another Node process over its stdin and stdout", async () => {
    const child = spawn(process.execPath, [server], { stdio: ["pipe", "pipe", "inherit"] });
    const exited = new Promise<number | null>((resolve) => child.once("exit", resolve));
    const client = connectApp({ input: child.stdout, output: child.stdin });
    const changed = new Promise<EventEnvelope>((resolve) => {
      client.subscribe((envelope) => {
        if (envelope.event === "overview.changed") {
          resolve(envelope);
        }
      });
    });

    const reply = await client.call("overview.start");
    const envelope = await changed;
    client.close();

    expect(reply).toEqual({ id: "1", ok: true });
    const [inProcess] = await runOverview();
    expect(envelope).toMatchObject({ seq: 1, event: "overview.changed" });
    expect(envelope.payload).toEqual(inProcess?.payload);
    expect(client.problems).toEqual([]);
    expect(await exited).toBe(0);
  }, 30_000);
});
