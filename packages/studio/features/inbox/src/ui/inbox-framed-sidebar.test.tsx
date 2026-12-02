// @vitest-environment jsdom

import { NarrowProvider, PresentationProvider } from "@halonicjs/studio-kit";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it } from "vitest";
import { fakeRuns } from "../fake-runs.test-helper.ts";
import { Inbox } from "../inbox.ts";
import { waitingRun } from "../test-runs.test-helper.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { InboxView } from "./inbox-page.tsx";

afterEach(unmountAll);

const now = () => new Date(2026, 10, 8, 10, 43);
const review = waitingRun("r1", {
  lastWaitingAt: new Date(2026, 10, 8, 9, 0).toISOString(),
  waitingFor: { title: "Approve this reply?", body: "" },
});

async function openInbox(framed: boolean, narrow = false) {
  const root = render(
    <NarrowProvider narrow={narrow}>
      <InboxView inbox={new Inbox(fakeRuns([review]).runs, now)} now={now} framed={framed} />
    </NarrowProvider>,
  );
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return root;
}

async function openFirstRow(root: HTMLElement) {
  await act(async () => {
    root.querySelector<HTMLElement>('[role="grid"] tr [role="gridcell"]')?.click();
  });
}

function classesOf(element: Element | null): string[] {
  return (element?.className ?? "").split(" ");
}

function panes(root: HTMLElement) {
  return {
    list: root.querySelector('[data-pane="list"]'),
    item: root.querySelector('[data-pane="item"]'),
  };
}

verifies("inbox.framed-sidebar", () => {
  it("puts the list on the window's frame and the item on a framed panel 8px beside it", async () => {
    const root = await openInbox(true);
    await openFirstRow(root);
    const { list, item } = panes(root);

    expect(list?.parentElement?.tagName).toBe("MAIN");
    expect(classesOf(list?.parentElement ?? null)).toContain("gap-2");
    expect(classesOf(list)).not.toContain("border-e");
    // The rows end 8px from the panel: the frame's gap, with no padding of the list's own.
    expect(
      classesOf(
        root.querySelector('[data-pane="list"] [role="grid"]')?.closest(".overflow-y-auto") ?? null,
      ),
    ).toEqual(expect.arrayContaining(["ps-2"]));
    expect(classesOf(item)).toEqual(
      expect.arrayContaining(["rounded-lg", "border", "border-border", "bg-app-panel"]),
    );
  });

  it("keeps the list and the item on Studio's panel, with a line between them, in Studio's window", async () => {
    const root = await openInbox(false);
    const { list, item } = panes(root);

    expect(root.querySelector("main")).toBeNull();
    expect(classesOf(list)).toEqual(expect.arrayContaining(["border-e", "border-border"]));
    expect(classesOf(item)).not.toContain("rounded-lg");
  });

  it("shows the list on the frame, then the open item on the framed panel, one pane at a time", async () => {
    const root = await openInbox(true, true);
    expect(classesOf(panes(root).item)).toContain("hidden");

    await openFirstRow(root);
    const { list, item } = panes(root);
    expect(classesOf(list)).toContain("hidden");
    expect(classesOf(item)).toEqual(expect.arrayContaining(["flex", "rounded-lg"]));
  });
});

verifies("shell.phone-shortcut", () => {
  async function openOn(presentation: "phone" | "desktop", served: boolean) {
    const root = render(
      <PresentationProvider presentation={presentation}>
        <NarrowProvider narrow={presentation === "phone"}>
          <InboxView
            inbox={new Inbox(fakeRuns([review]).runs, now)}
            now={now}
            framed
            served={served}
          />
        </NarrowProvider>
      </PresentationProvider>,
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    return root;
  }

  it("runs the Inbox's own window on the served page on a phone on one ground, as the phone's Inbox, under its heading", async () => {
    const root = await openOn("phone", true);

    const heading = root.querySelector("h1");
    expect(heading?.textContent).toBe("Inbox");
    expect(heading?.closest(".sr-only")).toBeNull();
    // The rows start as far in as the phone's Inbox's, with no frame of their own.
    expect(
      classesOf(
        root.querySelector('[data-pane="list"] [role="grid"]')?.closest(".overflow-y-auto") ?? null,
      ),
    ).toContain("px-2");

    await openFirstRow(root);
    const { item } = panes(root);
    expect(classesOf(item)).not.toEqual(expect.arrayContaining(["rounded-lg"]));
    expect(classesOf(item)).not.toContain("bg-app-panel");
    expect(classesOf(item?.parentElement ?? null)).not.toContain("gap-2");
    expect(item?.textContent).toContain("Approve this reply?");
  });

  it("keeps the frame in the desktop app's own window at phone width", async () => {
    const root = await openOn("phone", false);

    expect(root.querySelector("h1")?.closest(".sr-only")).not.toBeNull();
    await openFirstRow(root);
    const { item } = panes(root);
    expect(classesOf(item)).toEqual(expect.arrayContaining(["rounded-lg"]));
    expect(classesOf(item?.parentElement ?? null)).toContain("gap-2");
  });

  it("keeps the frame in the served page's own window at desktop widths", async () => {
    const root = await openOn("desktop", true);

    await openFirstRow(root);
    const { list, item } = panes(root);
    expect(classesOf(item)).toEqual(expect.arrayContaining(["rounded-lg", "bg-app-panel"]));
    expect(classesOf(list?.parentElement ?? null)).toContain("gap-2");
  });
});
