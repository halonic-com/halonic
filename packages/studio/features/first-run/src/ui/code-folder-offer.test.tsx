// @vitest-environment jsdom
import { AgentsHostService } from "@halonicjs/studio-feature-agents/api";
import { AiChatsService, ItemChatService } from "@halonicjs/studio-feature-assistant/api";
import { ModelsFilesService } from "@halonicjs/studio-feature-models/api";
import { RunsListService } from "@halonicjs/studio-feature-runs/api";
import type { ServiceKey, WorkspaceContext } from "@halonicjs/studio-shell";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { FirstRunService, type FolderItemsFacts, SampleWorkspaceService } from "../api.ts";
import { OwnCard } from "./own-card.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mounted: { root: Root; container: HTMLElement }[] = [];

afterEach(() => {
  for (const { root, container } of mounted.splice(0)) {
    act(() => root.unmount());
    container.remove();
  }
  vi.restoreAllMocks();
});

const nothing = () => () => {};
const OFFER = "Add an agent to this folder, not done";
const EMPTY_CODE_FOLDER: FolderItemsFacts = { kind: "code-folder", hasItems: false };

/**
 * Home's context in an Acme folder on the test model, with no agent and no runs: `folderItems` is
 * the app's read of the folder, absent where the app can't read it.
 */
function acmeContext(folderItems?: () => Promise<FolderItemsFacts>) {
  const chats = { newChat: vi.fn(async () => "chat-1") };
  const itemChat = { describe: vi.fn(async () => {}) };
  const services = new Map<ServiceKey<unknown>, unknown>([
    [FirstRunService, { isDemo: false, isOnHere: false }],
    [
      SampleWorkspaceService,
      { ownCardMemory: () => "unseen", recordOwnCard: () => {}, folderItems },
    ],
    [RunsListService, { state: { runs: [], loaded: true }, subscribe: nothing }],
    [AgentsHostService, { list: async () => [], subscribe: nothing }],
    [
      ModelsFilesService,
      {
        readModels: async () => "aliases:\n  default:\n    provider: mock\n    model: m1\n",
        readProviders: async () => [
          { path: "providers/mock.yaml", text: "id: mock\nname: Test model\ntype: mock\n" },
        ],
        readWorkspace: async () => null,
        subscribe: nothing,
      },
    ],
    [AiChatsService, chats],
    [ItemChatService, itemChat],
  ]);
  const lookup = {
    get: (key: ServiceKey<unknown>) => services.get(key),
    find: (key: ServiceKey<unknown>) => services.get(key),
  };
  const announcer = { announce: vi.fn() };
  const context = {
    services: lookup,
    announcer,
    runCommand: vi.fn(),
  } as unknown as WorkspaceContext;
  return { context, chats, itemChat, announcer };
}

async function renderCard(
  context: WorkspaceContext,
  openChat?: (chatId: string) => void,
): Promise<HTMLElement> {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  const props = openChat === undefined ? {} : { openChat };
  await act(async () => root.render(<OwnCard context={context} attempt={0} {...props} />));
  return container;
}

/** The setup rows' names: the three steps' start with "Step", the offer's lone row doesn't. */
function rowLabels(card: HTMLElement): (string | null)[] {
  const rows = card.querySelectorAll(`[aria-label^='Step'], [aria-label="${OFFER}"]`);
  return [...rows].map((row) => row.getAttribute("aria-label"));
}

async function openOffer(card: HTMLElement): Promise<void> {
  const row = card.querySelector<HTMLElement>(`[role="gridcell"][aria-label="${OFFER}"]`);
  await act(async () => row?.click());
}

verifies("first-run.code-folder-offer", () => {
  it("offers one row in a code folder without items, in place of the three steps", async () => {
    const { context } = acmeContext(async () => EMPTY_CODE_FOLDER);
    const card = await renderCard(context, vi.fn());
    await vi.waitFor(() => expect(rowLabels(card)).toEqual([OFFER]));
    expect(card.textContent).toContain("Give it a name and say what it should do.");
    expect(card.textContent).not.toContain("of 3 done");
  });

  it("draws the offer row's circle with a plus, not a step number", async () => {
    const { context } = acmeContext(async () => EMPTY_CODE_FOLDER);
    const card = await renderCard(context, vi.fn());
    await vi.waitFor(() => expect(rowLabels(card)).toEqual([OFFER]));
    const row = card.querySelector<HTMLElement>(`[role="gridcell"][aria-label="${OFFER}"]`);
    const circle = row?.querySelector<HTMLElement>('[aria-hidden="true"] > .rounded-full');
    expect(circle?.querySelector("svg")).not.toBeNull();
    expect(circle?.textContent).toBe("");
    expect(row?.textContent).not.toMatch(/\d/);
  });

  it("starts a chat holding the offer's words, unsent, and opens it in Home's pane", async () => {
    const { context, chats, itemChat } = acmeContext(async () => EMPTY_CODE_FOLDER);
    const openChat = vi.fn();
    const card = await renderCard(context, openChat);
    await vi.waitFor(() => expect(rowLabels(card)).toEqual([OFFER]));
    await openOffer(card);
    expect(chats.newChat).toHaveBeenCalledWith(context, "Add an agent to this folder");
    expect(openChat).toHaveBeenCalledWith("chat-1");
    expect(itemChat.describe).not.toHaveBeenCalled();
  });

  it("still offers the row on a phone, and opens the chat in the side panel there", async () => {
    const { context, chats, itemChat } = acmeContext(async () => EMPTY_CODE_FOLDER);
    const card = await renderCard(context);
    await vi.waitFor(() => expect(rowLabels(card)).toEqual([OFFER]));
    await openOffer(card);
    expect(itemChat.describe).toHaveBeenCalledWith("Add an agent to this folder", context);
    expect(chats.newChat).not.toHaveBeenCalled();
  });

  it("says why when the chat can't start", async () => {
    const { context, chats, announcer } = acmeContext(async () => EMPTY_CODE_FOLDER);
    chats.newChat.mockRejectedValueOnce(new Error("The folder is read-only."));
    const card = await renderCard(context, vi.fn());
    await vi.waitFor(() => expect(rowLabels(card)).toEqual([OFFER]));
    await openOffer(card);
    expect(announcer.announce).toHaveBeenCalledWith(
      expect.stringContaining("Couldn't start a chat."),
      "assertive",
    );
  });

  it("shows the three steps in a code folder with items, and in a workspace project", async () => {
    for (const facts of [
      { kind: "code-folder", hasItems: true },
      { kind: "workspace-project", hasItems: true },
    ] as const) {
      const card = await renderCard(acmeContext(async () => facts).context, vi.fn());
      await vi.waitFor(() => expect(rowLabels(card)).toHaveLength(3));
      expect(rowLabels(card)).not.toContain(OFFER);
    }
  });

  it("shows the three steps where the app can't read the folder's items", async () => {
    const card = await renderCard(acmeContext().context, vi.fn());
    await vi.waitFor(() => expect(rowLabels(card)).toHaveLength(3));
  });

  it("shows the three steps and reports the error when the folder's items can't be read", async () => {
    const error = new Error("Can't read .halonic/");
    const report = vi.spyOn(console, "error").mockImplementation(() => {});
    const card = await renderCard(
      acmeContext(async () => {
        throw error;
      }).context,
      vi.fn(),
    );
    await vi.waitFor(() => expect(rowLabels(card)).toHaveLength(3));
    expect(report).toHaveBeenCalledWith(expect.any(String), error);
  });
});
