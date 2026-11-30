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

/** The Overview feature booted headless, bridged to its app's buses, with a way to stop it. */
export interface BootedOverview {
  readonly app: HeadlessApp<OverviewCommands, OverviewEvents>;
  /** Stops the overview and closes the app. */
  stop(): Promise<void>;
}

/**
 * Boots the Overview feature with no screens on an in-memory `AgentMessaging` that holds one
 * agent with one piece of work. `overview.start` starts it and every change is sent as
 * `overview.changed`.
 */
export function bootOverview(): BootedOverview {
  const messaging = new FakeAgentMessaging();
  const acme = messaging.addSource({ label: "Paperclip · Acme" });
  const chief = messaging.addAgent(acme.id, { name: "Chief", activity: "working" });
  messaging.addWork(acme.id, { label: "ACME-1", title: "Pick a logo", assignee: chief.id });

  const app = HeadlessApp.boot<OverviewCommands, OverviewEvents>({
    features: [overviewFeature],
    fakes: [fakeService(OverviewMessagingService, messaging)],
  });
  // Until the feature split (3a–3e) registers them in `feature.ts`, the scenario bridges the
  // store to the app's command and event buses itself.
  const overview = app.service(OverviewService);
  overview.subscribe(() => app.events.emit("overview.changed", overview.snapshot()));
  app.commands.register("overview.start", () => overview.start());
  return {
    app,
    stop: () => {
      overview.stop();
      return app.close();
    },
  };
}

/**
 * Sends `overview.start` to a booted Overview and gives back the events it emitted. The
 * headless test runs it in Vitest and in a fresh Node.
 */
export async function run(): Promise<readonly EmittedEvent[]> {
  const { app, stop } = bootOverview();
  try {
    await app.send("overview.start");
    return app.emitted();
  } finally {
    await stop();
  }
}
