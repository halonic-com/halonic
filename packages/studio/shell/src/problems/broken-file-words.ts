// React-free, so `@halonicjs/studio-shell/feature` can offer it to a feature's `api.ts`.
import type { FileWithErrors } from "./files-with-errors.ts";

/** The words of a broken file's row and its ⋮ menu (C348). */
export const brokenFileWords = {
  /** The row's chip: "1 problem", "3 problems". */
  problems: (count: number) => (count === 1 ? "1 problem" : `${count} problems`),
  /** The row's reason, under its name: "Line 2: A value has ": " in it." */
  reason: ({ line, reason }: FileWithErrors["firstError"]) => `Line ${line}: ${reason}`,
  openFile: "Open file",
  showInFiles: "Show in Files",
  /** No dialog, as the file tree deletes: the toast's Undo brings the file back. */
  delete: "Delete",
} as const;
