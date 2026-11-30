// @vitest-environment jsdom

import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { memoryHost, memoryRuns, show, unmount } from "../test-support.tsx";
import { reply } from "./page-fixtures.ts";
import { WorkflowScreen } from "./workflow-page.tsx";

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => {
  unmount();
  vi.useRealTimers();
});

const cardOf = (page: HTMLElement, stepId: string) =>
  page.querySelector<HTMLButtonElement>(`button[data-step="${stepId}"]`);
const tabNamed = (page: HTMLElement, name: string) =>
  [...page.querySelectorAll<HTMLElement>("[role=tab]")].find((tab) =>
    tab.textContent?.startsWith(name),
  );

verifies("workflows.page.step-card", () => {
  // The canvas starts on the page's pick (HAL-21876, #7227): before, a docked card's step came
  // back to Flow unselected.
  it.each(["Configuration", "Runs"])(
    "keeps the docked card's step selected when the person comes back to Flow from %s",
    async (otherTab) => {
      const { host } = memoryHost([], [], [reply]);
      const page = await show(
        <WorkflowScreen host={host} runs={memoryRuns().source} hubId="acme" id="reply" />,
      );
      await act(async () => cardOf(page, "write")?.click());
      expect(cardOf(page, "write")?.getAttribute("aria-pressed")).toBe("true");

      await act(async () => tabNamed(page, otherTab)?.click());
      expect(cardOf(page, "write")).toBeNull();
      await act(async () => tabNamed(page, "Flow")?.click());
      expect(cardOf(page, "write")?.getAttribute("aria-pressed")).toBe("true");
      expect(cardOf(page, "start")?.getAttribute("aria-pressed")).toBe("false");
    },
  );
});
