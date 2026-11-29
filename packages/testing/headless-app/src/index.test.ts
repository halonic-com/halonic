import { serviceKey } from "@halonicjs/app";
import { defineFeature } from "@halonicjs/studio-shell/feature";
import { describe, expect, it } from "vitest";
import { fakeService, HeadlessApp, HeadlessAppError } from "./headless-app.ts";
import { modulesLoadedBy, rendererModules } from "./loaded-modules.ts";
import { run as runOverview } from "./overview-scenario.ts";

const overviewScenario = new URL("./overview-scenario.ts", import.meta.url);

describe("the Overview feature, headless", () => {
  it("answers overview.start with the overview of the fake's agent and work", async () => {
    const events = await runOverview();

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      name: "overview.changed",
      payload: { kind: "ready", overview: { agents: [{ name: "Chief", idle: false }] } },
    });
  });

  it("boots and runs in a fresh Node with no React or React DOM loaded", async () => {
    const loaded = await modulesLoadedBy(overviewScenario);

    expect(loaded.some((url) => url.includes("/features/overview/src/feature.ts"))).toBe(true);
    expect(rendererModules(loaded)).toEqual([]);
  }, 30_000);
});

describe("modulesLoadedBy", () => {
  it("sees React when a script's run imports it", async () => {
    const loaded = await modulesLoadedBy(new URL("./react-fixture.ts", import.meta.url));

    expect(rendererModules(loaded)).not.toEqual([]);
  }, 30_000);
});

describe("rendererModules", () => {
  it("finds React and React DOM, and nothing else", () => {
    const loaded = [
      "file:///repo/node_modules/.pnpm/react@19.0.0/node_modules/react/index.js",
      "file:///repo/node_modules/.pnpm/react-dom@19.0.0/node_modules/react-dom/client.js",
      "file:///repo/node_modules/.pnpm/react-is@19.0.0/node_modules/react-is/index.js",
      "file:///repo/packages/core/app/src/index.ts",
    ];

    expect(rendererModules(loaded)).toEqual(loaded.slice(0, 2));
  });
});

describe("HeadlessApp", () => {
  const Clock = serviceKey<{ now(): number }>("acme.clock");
  const Greeter = serviceKey<{ greet(): string }>("acme.greeter");
  const greeterFeature = defineFeature({
    id: "greeter",
    title: "Greeter",
    needs: [Clock],
    provides: [Greeter],
    register(studio) {
      studio.services.provide(Greeter, (services) => ({
        greet: () => `Hello at ${services.get(Clock).now()}`,
      }));
      studio.places.add({
        id: "home",
        view: "GreeterPlace",
        load: () => Promise.reject(new Error("A headless app never loads screens.")),
      });
    },
  });

  it("builds a feature's services on its fakes and records its contributions as data", async () => {
    const app = HeadlessApp.boot({
      features: [greeterFeature],
      fakes: [fakeService(Clock, { now: () => 7 })],
    });

    expect(app.service(Greeter).greet()).toBe("Hello at 7");
    expect(app.contributions).toMatchObject([
      { feature: "greeter", point: "places", method: "add", value: { id: "home" } },
    ]);
    await app.close();
  });

  it("refuses a feature whose needed service has no fake", () => {
    expect(() => HeadlessApp.boot({ features: [greeterFeature] })).toThrow(HeadlessAppError);
  });

  it("refuses a feature that leaves out a service it lists in provides", () => {
    const silent = defineFeature({
      id: "silent",
      title: "Silent",
      provides: [Greeter],
      register() {},
    });

    expect(() => HeadlessApp.boot({ features: [silent] })).toThrow(/never provides it/);
  });

  it("keeps every event emitted, in order", async () => {
    const app = HeadlessApp.boot<Record<string, never>, { "acme.ticked": number }>({
      features: [],
    });

    app.events.emit("acme.ticked", 1);
    app.events.emit("acme.ticked", 2);

    expect(app.emitted()).toEqual([
      { name: "acme.ticked", payload: 1 },
      { name: "acme.ticked", payload: 2 },
    ]);
    await app.close();
  });
});
