// @vitest-environment jsdom

import { KindedError } from "@halonicjs/std";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { AgentsHost } from "../api.ts";
import { memoryAgentsHost } from "../memory-host.ts";
import { buttonNamed, openDialogsInJsdom, show, unmount } from "../test-support.tsx";
import { configurationWords } from "./configuration-words.ts";
import { PlacementProvider } from "./use-placement.tsx";
import { WhereItRuns } from "./where-it-runs.tsx";

const words = configurationWords.whereItRuns;
const ref = { hubId: "acme", id: "writer" };
/** The shell's reason for an error Halonic can't explain (microcopy 22 F13). */
const cantExplain = "Halonic ran into a problem it can't explain yet.";

beforeAll(openDialogsInJsdom);
afterEach(unmount);

function agentsHost(
  options: {
    placement?: boolean;
    unsaved?: () => boolean;
    studioStartsUnfenced?: boolean;
    changedAt?: () => string;
  } = {},
) {
  return memoryAgentsHost({
    hubs: [{ id: "acme", name: "Acme" }],
    agents: [{ ...ref, name: "Writer", harness: "claude-code" }],
    ...options,
  });
}

async function open(host: AgentsHost) {
  return show(<WhereItRuns host={host} settings={await host.settings(ref)} />);
}

function radioNamed(page: HTMLElement, name: string) {
  return [...page.querySelectorAll<HTMLInputElement>("input[type=radio]")].find(
    (input) =>
      document.getElementById(input.getAttribute("aria-labelledby") ?? "")?.textContent === name,
  );
}

/** The Callout box that says `text`: its fill class carries the tone. */
function calloutSaying(within: HTMLElement, text: string) {
  return [...within.querySelectorAll<HTMLElement>("[class*='-soft']")].find((box) =>
    box.textContent?.includes(text),
  );
}

/** The open warning, or `undefined`. */
function warning() {
  return document.querySelector<HTMLDialogElement>("dialog[open]") ?? undefined;
}

async function press(button: HTMLElement | undefined) {
  if (button === undefined) throw new Error("no such button");
  await act(async () => button.click());
}

/** Waits a frame: the warning's alert slot fills a frame after the request ends. */
async function nextFrame() {
  await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
}

/** Picks On this computer and confirms the warning, as a person does. */
async function chooseThisComputer(page: HTMLElement) {
  await press(radioNamed(page, words.onThisComputer));
  await press(buttonNamed(document.body, words.confirm));
}

verifies("agents.configuration.where-it-runs", () => {
  describe("Where it runs", () => {
    it("starts in a sandbox", async () => {
      const page = await open(agentsHost());
      expect(radioNamed(page, words.inSandbox)?.checked).toBe(true);
      expect(page.textContent).not.toContain(words.reviewAndConfirm);
    });

    it("warns before On this computer, with Cancel focused, and saves nothing on Cancel", async () => {
      const host = agentsHost();
      const page = await open(host);
      await press(radioNamed(page, words.onThisComputer));
      const dialog = warning();
      expect(dialog?.textContent).toContain(words.warningTitle("Writer"));
      expect(dialog?.textContent).toContain(words.warningAccess("Writer"));
      expect(dialog?.textContent).toContain(words.warningTrust("Writer"));
      expect(document.activeElement?.textContent).toBe(words.cancel);
      expect(buttonNamed(document.body, words.confirm)?.className).toContain("danger");
      await press(buttonNamed(document.body, words.cancel));
      expect(warning()).toBeUndefined();
      expect(radioNamed(page, words.inSandbox)?.checked).toBe(true);
      expect((await host.placement(ref))?.runsOn).toBe("sandbox");
    });

    it("saves On this computer once the person confirms", async () => {
      const host = agentsHost();
      const page = await open(host);
      await chooseThisComputer(page);
      expect(warning()).toBeUndefined();
      expect(radioNamed(page, words.onThisComputer)?.checked).toBe(true);
      expect((await host.placement(ref))?.runsOn).toBe("this-computer");
    });

    // Julian's condition (J): a changed file stops the choice until the person confirms again.
    it("holds the choice when the file changes, until the person reviews and confirms", async () => {
      const host = agentsHost();
      const page = await open(host);
      await chooseThisComputer(page);
      await act(async () => host.update(ref, { instructions: "Reply to everyone." }));
      expect(page.textContent).toContain(words.onHold("Writer"));
      // C569 (HAL-15414): it asks the person to act before the agent runs, so it's amber attention.
      expect(calloutSaying(page, words.onHold("Writer"))?.className).toContain("bg-attention-soft");
      expect(radioNamed(page, words.onThisComputer)?.checked).toBe(true);
      expect((await host.placement(ref))?.runsOn).toBe("on-hold");
      // HAL-15640: On this computer says it's on hold, in place of where Studio can't start it.
      expect(page.textContent).toContain(words.onHoldNote);
      expect(page.textContent).not.toContain(words.studioCantStart);

      await press(buttonNamed(page, words.reviewAndConfirm));
      expect(warning()?.textContent).toContain(words.warningTitle("Writer"));
      await press(buttonNamed(document.body, words.confirm));
      expect(page.textContent).not.toContain(words.onHold("Writer"));
      expect(page.textContent).not.toContain(words.onHoldNote);
      expect((await host.placement(ref))?.runsOn).toBe("this-computer");
    });

    it("starts the warning on hold with the file changed, and Open the file opens it beside the agent", async () => {
      const host = agentsHost();
      const opened: string[] = [];
      const page = await show(
        <PlacementProvider
          host={host}
          hubId="acme"
          id="writer"
          openFile={(path) => opened.push(path)}
        >
          <WhereItRuns host={host} settings={await host.settings(ref)} />
        </PlacementProvider>,
      );
      await chooseThisComputer(page);
      await act(async () => host.update(ref, { instructions: "Reply to everyone." }));
      await press(buttonNamed(page, words.reviewAndConfirm));
      expect(document.activeElement?.textContent).toBe(words.cancel);
      const first = warning()?.querySelector("p");
      expect(first?.textContent).toBe(`${words.fileChanged("Writer")} ${words.openFile}`);
      const link = buttonNamed(document.body, words.openFile);
      expect(link?.className).toContain("whitespace-nowrap");
      await press(link);
      expect(opened).toEqual([await host.filePath(ref)]);
      expect(warning()).toBeUndefined();
      expect((await host.placement(ref))?.runsOn).toBe("on-hold");
      // The way back: the Callout's Review and confirm is still on the page.
      expect(buttonNamed(page, words.reviewAndConfirm)).toBeDefined();
    });

    it("keeps the warning open and says why when the file can't be opened", async () => {
      const host = agentsHost();
      const failing: AgentsHost = {
        ...host,
        filePath: async () => {
          throw new KindedError("unavailable", "The agent host isn't answering.");
        },
      };
      const opened: string[] = [];
      const page = await show(
        <PlacementProvider
          host={failing}
          hubId="acme"
          id="writer"
          openFile={(path) => opened.push(path)}
        >
          <WhereItRuns host={failing} settings={await host.settings(ref)} />
        </PlacementProvider>,
      );
      await chooseThisComputer(page);
      await act(async () => host.update(ref, { instructions: "Reply to everyone." }));
      await press(buttonNamed(page, words.reviewAndConfirm));
      await press(buttonNamed(document.body, words.openFile));
      await nextFrame();
      expect(opened).toEqual([]);
      expect(warning()?.textContent).toContain(
        "Couldn't open Writer's file: The agent host isn't answering.",
      );
      expect(warning()?.textContent).not.toContain("answering..");
    });

    it("says the file changed without a link where the app can't open files, and not on a first choice", async () => {
      const host = agentsHost();
      const page = await open(host);
      await press(radioNamed(page, words.onThisComputer));
      expect(warning()?.textContent).not.toContain(words.fileChanged("Writer"));
      await press(buttonNamed(document.body, words.confirm));
      await act(async () => host.update(ref, { instructions: "Reply to everyone." }));
      await press(buttonNamed(page, words.reviewAndConfirm));
      expect(warning()?.querySelector("p")?.textContent).toBe(words.fileChanged("Writer"));
      expect(buttonNamed(document.body, words.openFile)).toBeUndefined();
    });

    it("says on which day and time the file changed, where the host can tell", async () => {
      // 14:02 on 9 Nov in the person's own time zone, whichever the test runs in.
      const changedAt = new Date(new Date().getFullYear(), 10, 9, 14, 2).toISOString();
      const host = agentsHost({ changedAt: () => changedAt });
      const page = await open(host);
      await chooseThisComputer(page);
      await act(async () => host.update(ref, { instructions: "Reply to everyone." }));
      await press(buttonNamed(page, words.reviewAndConfirm));
      const first = warning()?.querySelector("p")?.textContent;
      expect(first).toBe(words.fileChangedOn("Writer", changedAt));
      expect(first).toBe(
        "Writer's file changed on 9 Nov at 14:02. Studio can't show what changed, so check the file before you confirm.",
      );
      const lastYear = new Date(2025, 10, 9, 14, 2).toISOString();
      expect(words.fileChangedOn("Writer", lastYear, new Date(2026, 0, 5))).toBe(
        "Writer's file changed on 9 Nov 2025 at 14:02. Studio can't show what changed, so check the file before you confirm.",
      );
    });

    it("saves nothing when the file changes while the warning is open, and warns again", async () => {
      const host = agentsHost();
      const page = await open(host);
      await press(radioNamed(page, words.onThisComputer));
      await act(async () => host.update(ref, { instructions: "Changed meanwhile." }));
      await press(buttonNamed(document.body, words.confirm));
      await nextFrame();
      expect(warning()?.textContent).toContain(words.changedWhileOpen("Writer"));
      expect((await host.placement(ref))?.runsOn).toBe("sandbox");

      await press(buttonNamed(document.body, words.confirm));
      expect(warning()).toBeUndefined();
      expect((await host.placement(ref))?.runsOn).toBe("this-computer");
    });

    it("goes back to the sandbox at once, without a warning", async () => {
      const host = agentsHost();
      const page = await open(host);
      await chooseThisComputer(page);
      await press(radioNamed(page, words.inSandbox));
      expect(warning()).toBeUndefined();
      expect(radioNamed(page, words.inSandbox)?.checked).toBe(true);
      expect((await host.placement(ref))?.runsOn).toBe("sandbox");
    });

    // Julian's HAL-13201 review: the choice is for the saved file, which `halonic run` runs.
    it("says to confirm once the agent's file is saved while it has unsaved changes", async () => {
      const host = agentsHost({ unsaved: () => true });
      const page = await open(host);
      await press(radioNamed(page, words.onThisComputer));
      expect(warning()?.textContent).toContain(words.saveFirst("Writer"));
      expect(calloutSaying(document.body, words.saveFirst("Writer"))?.className).toContain(
        "bg-attention-soft",
      );
      const confirm = buttonNamed(document.body, words.confirm);
      expect(confirm?.getAttribute("aria-disabled")).toBe("true");
      // Sofia (HAL-13232): a screen reader hears why the button is unavailable.
      const reason = document.getElementById(confirm?.getAttribute("aria-describedby") ?? "");
      expect(reason?.textContent).toBe(words.saveFirst("Writer"));
      await press(confirm);
      expect((await host.placement(ref))?.runsOn).toBe("sandbox");
    });

    // Liam's condition 4 (HAL-13194): the hint follows what the host reports.
    it("says under On this computer that Studio can't start it, only while the host says so", async () => {
      const cant = await open(agentsHost());
      expect(cant.textContent).toContain(words.studioCantStart);
      // HAL-15848: it points to halonic in a terminal rather than a list of commands that goes stale.
      expect(words.studioCantStart).toBe(
        "Studio can't start it this way yet; halonic in a terminal on this computer can.",
      );
      expect(words.studioCantStart).not.toContain("halonic serve");
      unmount();
      const can = await open(agentsHost({ studioStartsUnfenced: true }));
      expect(can.textContent).toContain(words.onThisComputerNote);
      expect(can.textContent).not.toContain(words.studioCantStart);
    });

    it("says why it can't read the choice, and reads it again on Try again", async () => {
      const memory = agentsHost();
      let readable = false;
      const host: AgentsHost = {
        ...memory,
        placement: async (asked) => {
          if (!readable) throw new KindedError("unavailable", "The agent host isn't answering.");
          return memory.placement(asked);
        },
      };
      const page = await open(host);
      expect(page.textContent).toContain(words.couldntRead("The agent host isn't answering."));
      readable = true;
      await press(buttonNamed(page, configurationWords.tryAgain));
      expect(radioNamed(page, words.inSandbox)?.checked).toBe(true);
    });

    // Words check C571 (HAL-15403), rule E3: an internal error's own text never reaches the page.
    it("gives the can't-explain reason, not an internal error's text, when it can't read or save", async () => {
      const memory = agentsHost();
      const internal = new Error("ENOENT: placement.json");
      const unreadable: AgentsHost = {
        ...memory,
        placement: async () => {
          throw internal;
        },
      };
      const cantRead = await open(unreadable);
      expect(cantRead.textContent).toContain(words.couldntRead(cantExplain));
      expect(cantRead.textContent).not.toContain(internal.message);
      unmount();

      const unsaveable: AgentsHost = {
        ...memory,
        chooseSandbox: async () => {
          throw internal;
        },
      };
      await memory.chooseThisComputer(ref, (await memory.placement(ref))?.fingerprint ?? "");
      const cantSave = await open(unsaveable);
      await press(radioNamed(cantSave, words.inSandbox));
      expect(cantSave.textContent).toContain(words.notSaved(cantExplain));
      expect(cantSave.textContent).not.toContain(internal.message);
    });

    it("isn't drawn where Studio can't choose where agents run, and points to the desktop app", async () => {
      const page = await open(agentsHost({ placement: false }));
      expect(page.textContent).toBe(words.desktopOnly);
      expect(page.querySelector("input[type=radio]")).toBeNull();
    });
  });
});
