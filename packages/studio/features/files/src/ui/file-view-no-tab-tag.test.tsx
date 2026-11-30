// @vitest-environment jsdom
import type { WorkspaceContext } from "@halonicjs/studio-shell";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { fileItem } from "../file-item.ts";
import type { FilesHost } from "../files-host.ts";
import { forgetOpenedEditors, openedEditors } from "../test-support/code-editor.ts";
import { filesLookup } from "../test-support/lookup.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { contextHost } from "../test-support/sidebar.ts";
import { FileView } from "./file-view.tsx";

vi.mock("@halonicjs/studio-code-editor", () => import("../test-support/code-editor.ts"));

afterEach(() => {
  unmountAll();
  forgetOpenedEditors();
});

it("shows no 'Tab moves focus' tag, as nothing listens to the editor's mode", async () => {
  const host: FilesHost = { ...contextHost(), read: async () => "name: a\n" };
  const context = {
    services: filesLookup(host),
    announcer: { announce: () => {} },
  } as unknown as WorkspaceContext;
  const container = render(
    <FileView item={fileItem("models.yaml")} context={context} Sections={() => null} />,
  );
  for (let turn = 0; turn < 3; turn++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
  expect(openedEditors).toHaveLength(1);
  expect(openedEditors[0]?.options.onTabFocusChange).toBeUndefined();
  expect(container.textContent ?? "").not.toMatch(/tab moves focus/i);
});
