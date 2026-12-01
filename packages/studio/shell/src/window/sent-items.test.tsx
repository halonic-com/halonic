// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { defineFeature } from "../feature.ts";
import { createShell } from "../shell.ts";
import { currentLocation } from "../tabs/tab-set.ts";
import { FakeMediaQueries } from "../test-support/fake-media-query.ts";
import { fakeShowModal } from "../test-support/fake-show-modal.ts";
import { FakeTimers } from "../test-support/fake-timers.ts";
import { MapTarget } from "../test-support/map-target.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import type { SentItems } from "./sent-items.ts";
import { StudioWindow } from "./studio-window.tsx";
import { StudioWorkspace } from "./studio-workspace.ts";

let restoreMedia: () => void;
let restoreModal: () => void;

beforeEach(() => {
  restoreModal = fakeShowModal();
  restoreMedia = new FakeMediaQueries(1280).install();
});

afterEach(() => {
  unmountAll();
  restoreModal();
  restoreMedia();
  vi.restoreAllMocks();
});

/** An Acme agent kind, named "Agent <id>" in its tab. */
const agentsFeature = defineFeature({
  id: "agents",
  title: "Agents",
  register(studio) {
    studio.itemKinds.add({
      kind: "agent",
      label: "Agent",
      icon: "agents",
      place: "agents",
      open: { view: "AgentView", load: async () => ({ AgentView: () => <h1>Agent</h1> }) },
      tab: { describe: (item) => ({ label: `Agent ${item.id}` }), exists: () => true },
    });
  },
});

/** The pages app windows send, as the desktop app hears them from the shell. */
class FakeSentItems implements SentItems {
  private listener: ((key: string) => void) | undefined;

  subscribe(listener: (key: string) => void): () => void {
    this.listener = listener;
    return () => {
      this.listener = undefined;
    };
  }

  send(key: string): void {
    act(() => this.listener?.(key));
  }
}

function renderStudio(sentItems: SentItems) {
  const shell = createShell({ features: [agentsFeature], timers: new FakeTimers() });
  const services = new MapTarget();
  shell.services.instantiate(services);
  const workspace = new StudioWorkspace({ toasts: shell.toasts, services, name: "Acme" });
  render(
    <StudioWindow
      shell={shell}
      workspace={workspace}
      host="desktop-app"
      platform="windows"
      language="en"
      sentItems={sentItems}
      openAppWindow={() => undefined}
    />,
  );
  return workspace;
}

verifies("shell.rail-entry-window", () => {
  it("opens a page an app window sends in Studio's active tab, named as its kind names it", () => {
    const sent = new FakeSentItems();
    const workspace = renderStudio(sent);

    sent.send("agent/acme/sorter");

    expect(currentLocation(workspace.tabs.active)).toMatchObject({
      key: "agent/acme/sorter",
      title: "Agent sorter",
    });
    expect(workspace.tabs.state.tabs).toHaveLength(1);
  });

  it("opens a sent sidebar place under its name, and says in the console when it can't name one", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const sent = new FakeSentItems();
    const workspace = renderStudio(sent);

    sent.send("runs");
    expect(currentLocation(workspace.tabs.active)).toMatchObject({ key: "runs", title: "Runs" });

    sent.send("note/acme/n1");
    expect(currentLocation(workspace.tabs.active).key).toBe("runs");
    expect(errors).toHaveBeenCalledWith(expect.stringContaining('"note/acme/n1"'));
  });
});
