// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { type Announcer, createAnnouncer } from "../announcer/announcer.ts";
import type { StudioHost } from "../engine/engine-words.ts";
import { StudioHostContext } from "../engine/studio-host-context.ts";
import { FakeWelcomeStart } from "../test-support/fake-welcome-start.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { StudioStatusBar } from "./studio-status-bar.tsx";

let start: FakeWelcomeStart;
let announcer: Announcer;

beforeEach(() => {
  start = new FakeWelcomeStart();
  announcer = createAnnouncer();
});

afterEach(() => {
  unmountAll();
  announcer.dispose();
});

function renderBar(host: StudioHost) {
  return render(
    <StudioHostContext value={host}>
      <StudioStatusBar
        shell={{ announcer }}
        items={<span data-feature-item="">Main · 2 changes</span>}
        start={start}
      />
    </StudioHostContext>,
  );
}

verifies("shell.runs-ready-item", () => {
  it("shows Getting runs ready… before the items features added", () => {
    const root = renderBar("desktop-app");
    act(() => start.answer({ state: "starting", phase: "wsl_ready", seconds: 3 }));

    const text = root.textContent ?? "";
    expect(text).toContain("Getting runs ready…");
    expect(text.indexOf("Getting runs ready…")).toBeLessThan(text.indexOf("Main · 2 changes"));
  });

  it.each(["served", "phone"] as const)("shows no item in a %s Studio", (host) => {
    const root = renderBar(host);
    act(() => start.answer({ state: "starting", phase: "wsl_ready", seconds: 3 }));

    expect(root.textContent).not.toContain("Getting runs ready…");
    expect(root.textContent).toContain("Main · 2 changes");
  });
});
