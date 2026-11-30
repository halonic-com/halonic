// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it } from "vitest";
import { render, unmountAll } from "../test-support/render.tsx";
import { FailedStrip } from "./failed-strip.tsx";

afterEach(() => {
  unmountAll();
});

const buttonStarting = (root: HTMLElement, start: string) =>
  [...root.querySelectorAll("button")].find((one) => one.textContent?.startsWith(start));

verifies("runs.run-canvas-looks", () => {
  it("shows a button's done label after it worked, keeps it after a false, and focuses one that asks", async () => {
    const root = render(
      <FailedStrip
        name="Run failed"
        actions={[
          { label: "Copy details", doneLabel: "Copied", onClick: () => Promise.resolve() },
          { label: "Run again", doneLabel: "Started", onClick: () => Promise.resolve(false) },
          { label: "See the step", focus: true, onClick: () => undefined },
        ]}
      >
        The run stopped.
      </FailedStrip>,
    );
    expect(document.activeElement?.textContent).toBe("See the step");

    await act(async () => {
      buttonStarting(root, "Copy details")?.click();
      buttonStarting(root, "Run again")?.click();
    });

    expect(buttonStarting(root, "Copied")).toBeDefined();
    expect(buttonStarting(root, "Run again")).toBeDefined();
    expect(buttonStarting(root, "Started")).toBeUndefined();
  });
});
