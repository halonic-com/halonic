import { type InboxAnsweredView, InboxService } from "@halonicjs/studio-feature-inbox/api";
import { RunsListService } from "@halonicjs/studio-feature-runs/api";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { FirstRunDeviceService, FirstRunService, SampleWorkspaceService } from "./api.ts";
import { firstRunFeature } from "./feature.ts";

verifies("first-run.state", () => {
  describe("firstRunFeature", () => {
    it("is registered under its folder name", () => {
      expect(firstRunFeature.id).toBe("first-run");
    });
  });
});

type Factory = (services: {
  get: (key: unknown) => unknown;
  find: (key: unknown) => unknown;
}) => unknown;

/** The answered views the First Run service adds to an Inbox, as the feature registers it. */
function answeredViews(): InboxAnsweredView[] {
  const factories = new Map<unknown, Factory>();
  const studio = new Proxy(
    {},
    {
      get: () => ({
        add: () => {},
        addCard: () => {},
        provide: (key: unknown, factory: Factory) => factories.set(key, factory),
      }),
    },
  );
  firstRunFeature.register(studio as never);
  const added: InboxAnsweredView[] = [];
  const inbox = {
    addSetupSource: () => () => {},
    addAnsweredView: (view: InboxAnsweredView) => added.push(view),
  };
  const runs = {
    state: { runs: [], loaded: true, error: undefined, workflows: undefined },
    subscribe: () => () => {},
    source: { log: async () => [] },
  };
  const got = new Map<unknown, unknown>([
    [RunsListService, runs],
    [SampleWorkspaceService, { isSample: () => true }],
    [
      FirstRunDeviceService,
      { folder: "/docs/Acme sample", read: () => undefined, write: () => {} },
    ],
  ]);
  const services = {
    get: (key: unknown) => got.get(key),
    find: (key: unknown) => (key === InboxService ? inbox : undefined),
  };
  factories.get(FirstRunService)?.(services);
  return added;
}

verifies("first-run.you-did-it-run-again", () => {
  it('gives "You did it" in the Inbox the pane with Run again for after its Close', async () => {
    const [youDidIt] = answeredViews();
    const afterClose = youDidIt?.afterClose;
    expect(afterClose?.view).toBe("AfterWinView");
    const loaded = (await afterClose?.load()) as { AfterWinView?: unknown } | undefined;
    expect(loaded?.AfterWinView).toBeTypeOf("function");
  });
});
