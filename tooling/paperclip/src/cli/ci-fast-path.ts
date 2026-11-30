import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fastPathReport, formatReport } from "../ci-fast-path/report.ts";

/**
 * pnpm exec node tooling/paperclip/src/cli/ci-fast-path.ts [repo folder]
 *
 * Checks that a repo's workflow wires each CI fast-path pattern its
 * `.github/ci-fast-path.json` turns on (HAL-17911) and prints, for each one
 * that isn't wired, what is missing and the YAML to add. Exits 1 when
 * something is missing or the file is wrong, 0 otherwise (also without the
 * file). Reads files only.
 */

const [dir = ".", ...rest] = process.argv.slice(2);
if (rest.length > 0) {
  console.error("usage: ci-fast-path.ts [repo folder]");
  process.exitCode = 2;
} else {
  const root = resolve(dir);
  const report = await fastPathReport(async (path) => {
    try {
      return await readFile(resolve(root, path), "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
  });
  console.log(formatReport(report));
  const failed =
    report.kind === "invalid" ||
    (report.kind === "checked" && report.patterns.some((pattern) => pattern.state === "missing"));
  if (failed) process.exitCode = 1;
}
