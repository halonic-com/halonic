import type { CommandSpec } from "@halonicjs/app";
import {
  OverviewMessagingService,
  OverviewService,
  type OverviewState,
} from "@halonicjs/studio-feature-overview/api";
import { overviewFeature } from "@halonicjs/studio-feature-overview/feature";
import { FakeAgentMessaging } from "@halonicjs/testing-contracts";
import { type EmittedEvent, fakeService, HeadlessApp } from "./headless-app.ts";

type OverviewCommands = { "overview.start": CommandSpec<void, void> };
type OverviewEvents = { "overview.changed": OverviewState };

/**
 * The Overview feature with no screens: boots it on an in-memory `AgentMessaging` that holds
 * one agent with one piece of work, sends `overview.start`, and gives back the events the
 * overview emitted. The headless test runs it in Vitest and in a fresh Node.
 */
export async function run(): Promise<readonly EmittedEvent[]> {
  const messaging = new FakeAgentMessaging();
  const acme = messaging.addSource({ label: "Paperclip · Acme" });
  const chief = messaging.addAgent(acme.id, { name: "Chief", activity: "working" });
  messaging.addWork(acme.id, { label: "ACME-1", title: "Pick a logo", assignee: chief.id });

  const app = HeadlessApp.boot<OverviewCommands, OverviewEvents>({
    features: [overviewFeature],
    fakes: [fakeService(OverviewMessagingService, messaging)],
  });
  // Until the app boundary (renderer prep 1b) lands, the test bridges the store to the app's
  // command and event buses itself.
  const overview = app.service(OverviewService);
  overview.subscribe(() => app.events.emit("overview.changed", overview.snapshot()));
  app.commands.register("overview.start", () => overview.start());

  try {
    await app.send("overview.start");
    return app.emitted();
  } finally {
    overview.stop();
    await app.close();
  }
}
