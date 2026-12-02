import type { FilesRevealAnswer } from "@halonicjs/studio-feature-files/api";
import { vi } from "vitest";

/**
 * Stands in for the Files feature's `showInCode` in every test file of this package (see
 * `mock-files-api.spec.ts`): a test sets what it answers and checks what it was asked.
 */
export const showInCode = vi.fn(
  async (_openItem: unknown, _path: string): Promise<FilesRevealAnswer> => "shown",
);
