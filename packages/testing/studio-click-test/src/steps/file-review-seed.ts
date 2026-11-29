import type { TextInFile } from "../place-words.ts";
import type { StepContext } from "../runner.ts";
import { xpathString } from "../screen.ts";

const filesWordsFile = "packages/studio/features/files/src/files-words.ts";

/**
 * The words the review steps read. No words entry point exports these, so `file-review.test.ts`
 * checks each is still in its file.
 */
export const reviewWords = {
  /** Code's entry on the rail (`files.rail-entry`). */
  railEntry: { text: "Code", file: "packages/studio/features/files/src/rail-entry.ts" },
  codeTitle: { text: "Code", file: filesWordsFile },
  changedChip: { text: "Changed", file: filesWordsFile },
  /** The Changed chip's count, as `filesWords.changedCount` names one file. */
  oneFileToReview: { text: "1 file to review", file: filesWordsFile },
  acceptFile: { text: "Accept file", file: filesWordsFile },
} as const satisfies Record<string, TextInFile>;

/**
 * The demo file the steps give a change to review, found by the search for "writer", which shows
 * its row under open folders; `file-review.test.ts` checks the Acme example still holds it.
 */
export const reviewedFile = {
  search: "writer",
  path: "hubs/support/agents/writer.agent.yaml",
  name: "writer.agent.yaml",
} as const;

/** The line the seeded review says the assistant removed from the end of the file. */
export const removedLine = "# Click test: a line the assistant removed (HAL-21350).";

/** The review bar's Accept file, wherever the file is open. */
export const acceptFileButton = `//button[normalize-space()=${xpathString(reviewWords.acceptFile.text)}]`;

// Runs in the page, which holds the shell's IPC. The demo is the first of `Acme demo`,
// `Acme demo 2`, … in Documents that is open in this window: the shell refuses a folder that
// isn't. The record is what `serializeReviewRecord` writes (`@halonicjs/app`), named by the
// path's SHA-256, with the file as it is now as last seen, so the app's check keeps it, and a
// baseline with one more line, so the file has one part to review. Without the record, nothing.
const pageScript = (action: "seed" | "remove"): string => `
  const [path, removed, done] = arguments;
  const invoke = (command, args) => window.__TAURI_INTERNALS__.invoke(command, args);
  const hex = async (text) => {
    const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
    return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  };
  const act = async () => {
    const documents = String(await invoke("documents_folder")).replace(/[\\\\/]+$/, "");
    let refused = "";
    for (let number = 1; number <= 9; number += 1) {
      const workspace = documents + "\\\\" + (number === 1 ? "Acme demo" : "Acme demo " + number);
      let text;
      try {
        text = await invoke("fs_read", { workspace, path });
      } catch (error) {
        refused = JSON.stringify(error);
        continue;
      }
      if (typeof text !== "string") return "NO_FILE";
      const record = (await hex(path)) + ".json";
      if (${JSON.stringify(action)} === "remove") {
        await invoke("fs_remove", { workspace, folder: "review", path: record });
        return "removed";
      }
      const review = {
        format: 1,
        path,
        baseline: text + removed + "\\n",
        card: { chatId: "click-test", cardId: "hal-21350" },
        seen: "sha256:" + (await hex(text)),
        seenText: text,
      };
      await invoke("fs_write", { workspace, folder: "review", path: record, text: JSON.stringify(review, null, 2) + "\\n" });
      return "seeded";
    }
    return "NO_DEMO_FOLDER " + refused;
  };
  act().then(done, (error) => done("FAILED " + JSON.stringify(error)));
`;

/** What seeding answered: `seeded`, or why not, such as `NO_DEMO_FOLDER` with the last refusal. */
export async function seedReview(context: StepContext): Promise<string> {
  return String(
    await context.driver.runAsync(pageScript("seed"), [reviewedFile.path, removedLine]),
  );
}

/** Removes the seeded record again, for a step that ends before it accepts the change. */
export async function removeReview(context: StepContext): Promise<void> {
  await context.driver.runAsync(pageScript("remove"), [reviewedFile.path, removedLine]);
}
