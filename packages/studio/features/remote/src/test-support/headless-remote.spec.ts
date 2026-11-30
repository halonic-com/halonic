// A scenario, not a suite: Vitest runs only `*.test.ts`, and the `.spec.ts` name marks it as dev
// code, so it may import the testing packages. `headless.test.ts` runs it, in Vitest and in a fresh Node.
import type { CommandSpec, ListChange, ListPage, ListRange } from "@halonicjs/app";
import type { PairedPhone } from "@halonicjs/ports";
import { FakeRemoteControl } from "@halonicjs/testing-contracts";
import { type EmittedEvent, fakeService, HeadlessApp } from "@halonicjs/testing-headless-app";
import { RemoteControlService, RemotePhonesService } from "../api.ts";
import { remoteFeature } from "../feature.ts";
import { PairingFlow, type PairingView } from "../pairing/pairing-flow.ts";

type RemoteCommands = { "remote.phones.page": CommandSpec<ListRange, ListPage<PairedPhone>> };
type RemoteEvents = { "remote.phones.changed": ListChange<PairedPhone> };

/** The Remote feature booted headless on a fake host, bridged to its app's buses. */
export interface BootedRemote {
  readonly app: HeadlessApp<RemoteCommands, RemoteEvents>;
  /** The fake desktop service, which a test plays the phone through. */
  readonly remote: FakeRemoteControl;
  /** Stops following the phones and closes the app. */
  stop(): Promise<void>;
}

/**
 * Boots the Remote feature with no screens on a {@link FakeRemoteControl} that has one phone
 * paired already. `remote.phones.page` reads one range of the phones and each change is sent as
 * `remote.phones.changed`.
 */
export async function bootRemote(): Promise<BootedRemote> {
  const remote = new FakeRemoteControl();
  remote.addPhone({ name: "Pixel 8", pairedAt: "2026-11-01T09:00:00.000Z" });
  const app = HeadlessApp.boot<RemoteCommands, RemoteEvents>({
    features: [remoteFeature],
    fakes: [fakeService(RemoteControlService, remote)],
  });
  // Until navigation and commands are registered in `feature.ts` (step 4), the scenario bridges
  // the service to the app's command and event buses itself.
  const phones = app.service(RemotePhonesService);
  await phones.start();
  phones.subscribe((change) => app.events.emit("remote.phones.changed", change));
  app.commands.register("remote.phones.page", (range) => phones.page(range));
  return { app, remote, stop: () => app.close() };
}

/** Resolves once `flow` shows `stage`. */
function shown(flow: PairingFlow, stage: PairingView["stage"]): Promise<PairingView> {
  return new Promise((resolve) => {
    const check = () => {
      if (flow.view.stage !== stage) return;
      stop();
      resolve(flow.view);
    };
    const stop = flow.subscribe(check);
    check();
  });
}

/** Pairs a phone named `name` the way the Pair a phone dialog does, with no dialog. */
export async function pairPhone(remote: FakeRemoteControl, name: string): Promise<void> {
  const flow = new PairingFlow(remote);
  flow.start();
  await shown(flow, "code");
  remote.phoneUsesCode({ name, platform: "ios" });
  await shown(flow, "check");
  await flow.allow();
  await shown(flow, "paired");
  await flow.close();
}

/** What {@link run} saw: the events, and the newest phone read by range afterwards. */
export interface RemoteRun {
  readonly events: readonly EmittedEvent[];
  readonly newest: ListPage<PairedPhone>;
}

/**
 * Pairs an iPhone through the fake host, then reads the first phone of the list. The headless
 * test runs it in Vitest and in a fresh Node.
 */
export async function run(): Promise<RemoteRun> {
  const { app, remote, stop } = await bootRemote();
  try {
    await pairPhone(remote, "iPhone");
    const newest = await app.send("remote.phones.page", { from: "index", start: 0, count: 1 });
    return { events: app.emitted(), newest };
  } finally {
    await stop();
  }
}
