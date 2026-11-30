import { modulesLoadedBy, rendererModules } from "@halonicjs/testing-headless-app";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { run } from "./test-support/headless-remote.spec.ts";

const scenario = new URL("./test-support/headless-remote.spec.ts", import.meta.url);

verifies("remote.phones-ranged", () => {
  it("pairs a phone through the fake host and reads it as the newest, by range", async () => {
    const { events, newest } = await run();

    expect(newest).toMatchObject({ start: 0, total: 2, items: [{ name: "iPhone" }] });
    expect(newest.older).toBeDefined();
    expect(events).toEqual([
      {
        name: "remote.phones.changed",
        payload: expect.objectContaining({
          list: "remote.phones",
          total: 2,
          added: [{ index: 0, item: expect.objectContaining({ name: "iPhone" }) }],
          removed: [],
        }),
      },
    ]);
  });

  it("boots, pairs and lists in a fresh Node with no React or React DOM loaded", async () => {
    const loaded = await modulesLoadedBy(scenario);

    expect(loaded.some((url) => url.includes("/features/remote/src/feature.ts"))).toBe(true);
    expect(rendererModules(loaded)).toEqual([]);
  }, 30_000);
});
