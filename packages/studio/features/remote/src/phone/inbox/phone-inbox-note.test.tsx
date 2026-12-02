// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it } from "vitest";
import { SCENE_COMPUTER } from "../../test-support/gateway-scene.ts";
import {
  disposeScenes,
  item,
  mountInbox,
  open,
  text,
} from "../../test-support/phone-inbox-scene.tsx";
import { buttonNamed } from "../../test-support/phone-messenger-scene.tsx";
import { unmountAll } from "../../test-support/render.tsx";

// The cases of options that need a note live here, next to `phone-inbox.test.tsx`, which is near
// the line limit.

afterEach(() => {
  unmountAll();
  disposeScenes();
});

const approval = item({
  options: [
    { id: "approve", label: "Approve" },
    { id: "reject", label: "Reject" },
    {
      id: "changes",
      label: "Request changes",
      noteRequired: true,
      noteLabel: "What should change?",
    },
  ],
});

verifies("remote.phone-inbox-option-note", () => {
  it("leaves out an option that needs a note and says where to choose it", async () => {
    await mountInbox([approval]);
    await open("Ship phase 2 now?");
    expect(buttonNamed("Approve")).toBeDefined();
    expect(buttonNamed("Reject")).toBeDefined();
    expect(buttonNamed("Request changes")).toBeUndefined();
    expect(text()).toContain(`Request changes needs a note: choose it on ${SCENE_COMPUTER}.`);
  });

  it("names every option it leaves out", async () => {
    const card = item({
      options: [
        { id: "approve", label: "Approve" },
        { id: "reject", label: "Reject", noteRequired: true },
        { id: "changes", label: "Request changes", noteRequired: true },
      ],
    });
    await mountInbox([card]);
    await open("Ship phase 2 now?");
    expect(buttonNamed("Reject")).toBeUndefined();
    expect(text()).toContain(
      `Reject and Request changes need a note: choose them on ${SCENE_COMPUTER}.`,
    );
  });

  it("says nothing about notes on a card whose options need none", async () => {
    await mountInbox([item()]);
    await open("Ship phase 2 now?");
    expect(text()).not.toContain("needs a note");
  });
});
