// @vitest-environment jsdom
import { createToastStore, ToastStoreProvider } from "@halonicjs/studio-kit";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TestTally, Version, VersionTests } from "../api.ts";
import { ChangesList } from "../changes-list.ts";
import { fakeSource, settle } from "../source.test-helper.ts";
import { fakeModal, restoreModal } from "../test-support/modal.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { ChangesView } from "./changes-page.tsx";

beforeEach(fakeModal);
afterEach(() => {
  unmountAll();
  restoreModal();
});

const workflowPath = "hubs/support/workflows/answer-mail.workflow.yaml";
const earlier: Version = { id: "a1", name: "Earlier", notes: "", author: "Ana", at: 0, files: [] };

/** Tests that answer `last` as the last known result and `next` after Run again. */
function fakeTests(
  last: TestTally | undefined,
  { next, canRun = true }: { readonly next?: TestTally; readonly canRun?: boolean } = {},
) {
  const lastResult = vi.fn(async (paths: readonly string[]) =>
    paths.includes(workflowPath) ? last : undefined,
  );
  const runAgain = vi.fn(async (_paths: readonly string[]) => next);
  const tests: VersionTests = canRun ? { lastResult, runAgain } : { lastResult };
  return { tests, lastResult, runAgain };
}

/** The page with one changed workflow, opened on Create version. */
async function openDialog(tests: VersionTests | undefined) {
  const fake = fakeSource({
    kind: "ready",
    changes: [{ path: workflowPath, status: "modified", staged: false }],
  });
  fake.setTexts(workflowPath, { before: "a\n", after: "b\n" });
  fake.setHistory([earlier]);
  const list = new ChangesList(fake.source);
  render(
    <ToastStoreProvider store={createToastStore()}>
      <ChangesView list={list} versionTests={tests} />
    </ToastStoreProvider>,
  );
  await act(settle);
  await act(async () => {
    [...document.querySelectorAll("button")]
      .find((element) => element.textContent?.trim() === "Create version")
      ?.click();
    await settle();
  });
  return { fake };
}

const dialogText = () => document.querySelector("dialog")?.textContent ?? "";

function dialogButton(label: string) {
  return [...(document.querySelector("dialog")?.querySelectorAll("button") ?? [])].find((element) =>
    element.textContent?.trim().startsWith(label),
  );
}

verifies("source-control.create-version-tests", () => {
  describe("the tests line", () => {
    it("shows the last known result with Run again, and opening never starts tests", async () => {
      const { lastResult, runAgain } = fakeTests({ passed: 3, total: 3 });
      await openDialog({ lastResult, runAgain });
      expect(lastResult).toHaveBeenCalledWith([workflowPath]);
      expect(dialogText()).toContain("All 3 tests pass");
      expect(dialogButton("Run again")).toBeDefined();
      expect(runAgain).not.toHaveBeenCalled();
    });

    it("says the test passes when there is only one", async () => {
      await openDialog(fakeTests({ passed: 1, total: 1 }).tests);
      expect(dialogText()).toContain("The test passes");
    });

    it("says the test fails when there is only one and it fails", async () => {
      await openDialog(fakeTests({ passed: 0, total: 1 }).tests);
      expect(document.querySelector("dialog .text-danger")?.textContent).toBe("The test fails");
    });

    it("says failing tests in danger text and still creates the version", async () => {
      const { fake } = await openDialog(fakeTests({ passed: 2, total: 3 }).tests);
      expect(document.querySelector("dialog .text-danger")?.textContent).toBe("1 of 3 tests fail");
      await act(async () => {
        dialogButton("Create version")?.click();
        await settle();
      });
      expect(fake.versions).toHaveLength(1);
    });

    it("runs the tests again and shows their new result", async () => {
      const { tests, runAgain } = fakeTests(
        { passed: 2, total: 3 },
        { next: { passed: 3, total: 3 } },
      );
      await openDialog(tests);
      await act(async () => {
        dialogButton("Run again")?.click();
        await settle();
      });
      expect(runAgain).toHaveBeenCalledWith([workflowPath]);
      expect(dialogText()).toContain("All 3 tests pass");
    });

    it("follows the ticked items", async () => {
      await openDialog(fakeTests({ passed: 3, total: 3 }).tests);
      expect(dialogText()).toContain("All 3 tests pass");
      await act(async () => {
        document.querySelector<HTMLInputElement>("dialog input[type=checkbox]")?.click();
        await settle();
      });
      expect(dialogText()).not.toMatch(/tests? (pass|fail)/);
    });

    it("has no Run again while the app can't run the tests", async () => {
      await openDialog(fakeTests({ passed: 3, total: 3 }, { canRun: false }).tests);
      expect(dialogText()).toContain("All 3 tests pass");
      expect(dialogButton("Run again")).toBeUndefined();
    });

    it("shows no line with no known result or no tests from the app", async () => {
      await openDialog(fakeTests(undefined).tests);
      expect(dialogText()).not.toMatch(/tests? (pass|fail)/);
      unmountAll();
      await openDialog(undefined);
      expect(dialogText()).not.toMatch(/tests? (pass|fail)/);
    });
  });
});
