// @vitest-environment jsdom

import { ClipboardProvider } from "@halonicjs/studio-kit";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FakeWelcomeStart } from "../test-support/fake-welcome-start.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { startView, type WelcomeStart } from "./start-status.ts";
import { Welcome } from "./welcome.tsx";
import { useWelcomeStart, type WelcomeStartState } from "./welcome-start.tsx";

let start: FakeWelcomeStart;
let writeClipboard: ReturnType<typeof vi.fn<(text: string) => Promise<boolean>>>;

beforeEach(() => {
  start = new FakeWelcomeStart();
  writeClipboard = vi.fn(async () => true);
});

afterEach(() => {
  unmountAll();
});

const offLine = "Open demo and Open folder work once the engine is running.";

function renderWelcome(onOpenFolder = vi.fn(async () => undefined)) {
  return render(
    <ClipboardProvider writeClipboard={writeClipboard}>
      <Welcome onOpenFolder={onOpenFolder} onTrySample={async () => undefined} start={start} />
    </ClipboardProvider>,
  );
}

function renderWithRecent(onOpen: (location: string) => Promise<undefined>) {
  const workspaces = [{ name: "Acme Support", location: "~/Documents/Acme Support" }];
  return render(
    <Welcome
      onOpenFolder={async () => undefined}
      recent={{ workspaces, onOpen, onRemove: () => undefined }}
      start={start}
    />,
  );
}

function row(root: HTMLElement): HTMLButtonElement {
  const found = root.querySelector<HTMLButtonElement>("li button");
  if (found === null) throw new Error("No Recent row");
  return found;
}

function button(root: HTMLElement, label: string): HTMLButtonElement {
  const found = [...root.querySelectorAll("button")].find((each) =>
    each.textContent?.includes(label),
  );
  if (found === undefined) throw new Error(`No ${label} button`);
  return found;
}

/** Hidden from screen readers: the unseen lines that keep the waiting line's room. */
const unseen = '[aria-hidden="true"]';

function statusTexts(root: HTMLElement): string[] {
  return [...root.querySelectorAll('[role="status"]')]
    .filter((each) => each.closest(unseen) === null)
    .map((each) => each.textContent ?? "");
}

/** The text a screen reader can reach: without the unseen lines. */
function spokenText(root: HTMLElement): string {
  const copy = root.cloneNode(true) as HTMLElement;
  for (const each of copy.querySelectorAll(unseen)) each.remove();
  return copy.textContent ?? "";
}

verifies("shell.welcome-start", () => {
  it("shows nothing and keeps the buttons on during the first 2 seconds", () => {
    const root = renderWelcome();
    start.answer({ state: "starting", seconds: 1 });

    expect(root.textContent).not.toContain("Starting Halonic…");
    expect(root.textContent).not.toContain(offLine);
    expect(button(root, "Open folder").getAttribute("aria-disabled")).toBeNull();
  });

  it("shows the waiting line from 2 seconds and turns the buttons off while the engine waits, saying why", () => {
    const root = renderWelcome();
    start.answer({ state: "starting", phase: "page_loaded", seconds: 3 });

    expect(root.textContent).toContain("Starting Halonic…");
    expect(root.textContent).toContain("3 s");
    const off = [...root.querySelectorAll("p")].find((each) => each.textContent === offLine);
    for (const label of ["Open demo", "Open folder"]) {
      const each = button(root, label);
      expect(each.getAttribute("aria-disabled")).toBe("true");
      expect(each.getAttribute("aria-describedby")).toContain(off?.id);
    }
  });

  it("hides New here? while the start shows, and moves focus from Open demo to the line (HAL-19399 G11)", () => {
    const root = renderWelcome();
    expect(document.activeElement?.textContent).toContain("Open demo");
    expect(root.textContent).toContain("New here?");

    start.answer({ state: "starting", phase: "page_loaded", seconds: 3 });
    expect(root.textContent).not.toContain("New here?");
    // No description points at the hidden time line.
    const describedBy = button(root, "Open demo").getAttribute("aria-describedby") ?? "";
    for (const id of describedBy.split(" ").filter(Boolean)) {
      expect(document.getElementById(id)).not.toBeNull();
    }
    const line = document.activeElement as HTMLElement;
    expect(line.textContent).toContain("Starting Halonic…");
    expect(line.querySelector('[role="status"]')).not.toBeNull();
    expect(line.hasAttribute("data-code-focus")).toBe(true);

    start.answer({ state: "ready", seconds: 4 });
    expect(root.textContent).toContain("New here?");
    expect(document.activeElement?.textContent).toContain("Open demo");
  });

  it("leaves focus on a busy button when the line shows", async () => {
    const root = renderWelcome();
    start.answer({ state: "starting", phase: "page_loaded", seconds: 1 });
    // jsdom's click doesn't focus the button, as a press in a browser does.
    button(root, "Open folder").focus();
    await act(async () => button(root, "Open folder").click());

    start.answer({ state: "starting", phase: "page_loaded", seconds: 3 });
    expect(document.activeElement?.textContent).toContain("Opening…");
  });

  it("keeps room for both sentences and Something wrong? from the moment the line shows", () => {
    const root = renderWelcome();
    start.answer({ state: "starting", seconds: 3 });
    // jsdom has no layout: the kit's WaitingLine keeps room for what it's told, unseen, in grid
    // cells as high as the tallest at any width (C513 M11; the kit's test checks the cells).
    const unseenParts = [...root.querySelectorAll(`${unseen}.invisible`)];
    const box = unseenParts[0]?.parentElement;
    expect(unseenParts.map((each) => each.textContent)).toEqual([
      "Starting Halonic…The first start takes longer than the next ones.",
      "Starting Halonic…Still starting. The first start unpacks Halonic's files, which can take up to a minute.",
      "Something wrong?",
    ]);
    expect(spokenText(root)).not.toContain("The first start takes longer");

    start.answer({ state: "starting", seconds: 12 });
    expect(root.querySelector(`${unseen}.invisible`)?.parentElement).toBe(box);
    expect(spokenText(root)).toContain("The first start takes longer than the next ones.");
    expect(button(root, "Something wrong?").closest(unseen)).toBeNull();
  });

  it("says Still starting from the shell's still_starting", () => {
    const root = renderWelcome();
    start.answer({ state: "still_starting", seconds: 34 });

    expect(spokenText(root)).toContain(
      "Still starting. The first start unpacks Halonic's files, which can take up to a minute.",
    );
    expect(spokenText(root)).not.toContain("The first start takes longer");
  });

  it("shows why it failed, focuses the failure and keeps the cause id and exit code off screen", async () => {
    const root = renderWelcome();
    start.answer({ state: "failed", seconds: 4, cause: "stopped", exitCode: 137 });

    const failure = root.querySelector('[role="group"]');
    expect(failure?.textContent).toContain("Halonic's engine didn't start");
    expect(failure?.textContent).toContain("Halonic's engine stopped while it was starting.");
    expect(document.activeElement).toBe(failure);
    expect(root.textContent).not.toContain("137");
    expect(root.textContent).not.toContain("stopped ·");
    expect(root.textContent).toContain(offLine);

    await act(async () => button(root, "Copy report").click());
    const report = writeClipboard.mock.calls[0]?.[0] ?? "";
    expect(report).toContain("Not running · cause stopped · exit code 137 · after 4 s");
    expect(report).toContain("Halonic 0.1.0 · macOS");
    expect(report).toContain(
      "Not checked     Halonic's files, profile folder and disk, because Check this computer wasn't run",
    );
  });

  it.each([
    ["timed_out", "Halonic waited a minute and got no answer from its engine."],
    ["missing", "Some of Halonic's files are missing or damaged."],
    ["broken", "Some of Halonic's files are missing or damaged."],
    ["blocked", "Something on this computer blocked Halonic from starting"],
    ["wsl_failed", "WSL didn't answer when Halonic started its engine."],
    ["other", "Halonic's engine couldn't start."],
    ["from_a_newer_shell", "Halonic's engine couldn't start."],
  ] as const)("words the cause %s", (cause, sentence) => {
    const root = renderWelcome();
    // A cause a newer window sends arrives as a plain string.
    start.answer({ state: "failed", seconds: 60, cause: cause as "other" });

    expect(root.textContent).toContain(sentence);
  });

  it.each(["wsl_missing", "distro_missing", "runtime_missing"] as const)(
    "counts %s as ready: the sandbox isn't set up yet",
    (cause) => {
      expect(
        startView({ state: "failed", phase: "engine_ready", cause, exitCode: null, seconds: 1 }),
      ).toEqual({ kind: "ready" });
      const root = renderWelcome();
      start.answer({ state: "failed", seconds: 1, cause });

      expect(root.textContent).not.toContain("didn't start");
      expect(button(root, "Open folder").getAttribute("aria-disabled")).toBeNull();
    },
  );

  it("holds a press before the engine is ready and runs it once it is", async () => {
    const onOpenFolder = vi.fn(async () => undefined);
    const root = renderWelcome(onOpenFolder);
    start.answer({ state: "starting", phase: "page_loaded", seconds: 1 });

    await act(async () => button(root, "Open folder").click());
    expect(onOpenFolder).not.toHaveBeenCalled();
    expect(button(root, "Opening…").getAttribute("aria-busy")).toBe("true");

    await act(async () => start.answer({ state: "starting", phase: "engine_ready", seconds: 1 }));
    expect(onOpenFolder).toHaveBeenCalledTimes(1);
  });

  it("keeps Open demo and Open folder on while only the agent host still starts (HAL-21485)", () => {
    const root = renderWelcome();
    start.answer({ state: "starting", phase: "wsl_ready", seconds: 3 });

    expect(root.textContent).toContain("Starting Halonic…");
    expect(root.textContent).not.toContain(offLine);
    for (const label of ["Open demo", "Open folder"]) {
      expect(button(root, label).getAttribute("aria-disabled")).toBeNull();
    }
  });

  it("opens a folder and the demo while the agent host is still starting (HAL-21485)", async () => {
    const onOpenFolder = vi.fn(async () => undefined);
    const onTrySample = vi.fn(async () => undefined);
    const root = render(
      <Welcome onOpenFolder={onOpenFolder} onTrySample={onTrySample} start={start} />,
    );
    start.answer({ state: "starting", phase: "wsl_ready", seconds: 3 });

    await act(async () => button(root, "Open folder").click());
    expect(onOpenFolder).toHaveBeenCalledTimes(1);
    await act(async () => button(root, "Open demo").click());
    expect(onTrySample).toHaveBeenCalledTimes(1);
  });

  it("opens a Recent row while the agent host is still starting", async () => {
    const onOpen = vi.fn(async () => undefined);
    const root = renderWithRecent(onOpen);
    // The engine is ready; the host, on Windows started through several wsl.exe steps, isn't.
    start.answer({ state: "starting", phase: "wsl_ready", seconds: 3 });

    await act(async () => row(root).click());
    expect(onOpen).toHaveBeenCalledWith("~/Documents/Acme Support");
  });

  it("holds a Recent row until the engine is ready, saying so on the row", async () => {
    const onOpen = vi.fn(async () => undefined);
    const root = renderWithRecent(onOpen);
    start.answer({ state: "starting", phase: "page_loaded", seconds: 1 });

    await act(async () => row(root).click());
    expect(onOpen).not.toHaveBeenCalled();
    expect(row(root).getAttribute("aria-busy")).toBe("true");
    expect(row(root).textContent).toContain("Starting the engine…");

    await act(async () => start.answer({ state: "starting", phase: "engine_ready", seconds: 2 }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("drops a held press when the start fails", async () => {
    const onOpenFolder = vi.fn(async () => undefined);
    const root = renderWelcome(onOpenFolder);
    start.answer({ state: "starting", phase: "page_loaded", seconds: 1 });
    await act(async () => button(root, "Open folder").click());

    await act(async () => start.answer({ state: "failed", seconds: 60, cause: "timed_out" }));
    expect(onOpenFolder).not.toHaveBeenCalled();
    expect(button(root, "Open folder").getAttribute("aria-busy")).not.toBe("true");
  });

  it("ends a held press without running it when Welcome goes away", async () => {
    let state: WelcomeStartState | undefined;
    function Holder({ watched }: { readonly watched: WelcomeStart }) {
      state = useWelcomeStart(watched);
      return null;
    }
    render(<Holder watched={start} />);
    start.answer({ state: "starting", phase: "page_loaded", seconds: 1 });
    const task = vi.fn(async () => "opened");
    const held = state?.afterEngine(task);

    unmountAll();
    await expect(held).resolves.toBeUndefined();
    expect(task).not.toHaveBeenCalled();
  });

  it("says Halonic is ready once, only after the line showed", () => {
    const root = renderWelcome();
    start.answer({ state: "starting", seconds: 1 });
    start.answer({ state: "ready", seconds: 1 });
    expect(statusTexts(root)).not.toContain("Halonic is ready");

    start.answer({ state: "starting", seconds: 5 });
    start.answer({ state: "ready", seconds: 6 });
    expect(root.textContent).not.toContain("Starting Halonic…");
    expect(statusTexts(root)).toContain("Halonic is ready");
  });

  it("tries again, and gives focus back to the leading button when the failure goes", async () => {
    const root = renderWelcome();
    start.answer({ state: "failed", seconds: 60, cause: "timed_out" });

    await act(async () => button(root, "Try again").click());
    expect(start.tries).toBe(1);

    start.answer({ state: "starting", seconds: 0 });
    expect(root.textContent).not.toContain("didn't start");
    expect(document.activeElement?.textContent).toContain("Open demo");
  });
});

it("shows no start without one", () => {
  const root = render(<Welcome onOpenFolder={async () => undefined} />);

  expect(statusTexts(root)).toEqual([]);
  expect(root.textContent).not.toContain("Starting Halonic…");
});

it("keeps the focus on a failure that is there when Welcome draws", () => {
  const start = new FakeWelcomeStart();
  start.report = {
    state: "failed",
    phase: "engine_ready",
    cause: "blocked",
    exitCode: null,
    seconds: 1,
  };
  const root = render(<Welcome onOpenFolder={async () => undefined} start={start} />);

  expect(document.activeElement).toBe(root.querySelector('[role="group"]'));
});
