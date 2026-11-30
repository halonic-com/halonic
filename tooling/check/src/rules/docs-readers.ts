import { docsReaders } from "../lib/affected-tests.ts";
import type { CheckContext } from "../lib/context.ts";
import { findDocReads } from "../lib/doc-reads.ts";
import { Report } from "../lib/problems.ts";

const listFile = "tooling/check/src/lib/affected-tests.ts";

/**
 * `docsReaders` in `lib/affected-tests.ts` names, for each doc a test reads,
 * the packages whose tests read it, so a change to that doc runs them. A
 * test in `tooling/check` compares the two, but it runs only when
 * `tooling/check` changes, so a pull request adding a test that reads a doc
 * could merge without the entry and turn later pull requests red
 * (HAL-19264). `pnpm check` runs on every pull request.
 *
 * CI runs those tests with the Turbo cache on, so each reader's test tasks
 * must also list the doc as an input, or a change to the doc alone replays
 * their cached result (HAL-22128).
 *
 * @param listed the map to check; the real `docsReaders` unless a test passes one
 */
export function checkDocsReaders(
  context: Pick<CheckContext, "files" | "packages" | "read">,
  listed: Readonly<Record<string, readonly string[]>> = docsReaders,
): Report {
  const report = new Report("docs-readers");
  const readersByDoc = new Map<string, Set<string>>();
  for (const { file, line, doc, reader } of findDocReads(context)) {
    readersByDoc.set(doc, new Set([...(readersByDoc.get(doc) ?? []), reader]));
    const entry = Object.hasOwn(listed, doc) ? listed[doc] : undefined;
    if (!entry?.includes(reader)) {
      report.error(
        file,
        `This test reads ${doc}, but docsReaders in ${listFile} doesn't list ${reader} for it, so a change to that doc wouldn't run this test. Add "${reader}" to its entry.`,
        line,
      );
    }
  }
  // The map's entries name this repo's docs: a tree without the file that
  // holds the map, such as a test's fixture repo, has none of them.
  if (!context.files.includes(listFile)) {
    return report;
  }
  for (const [doc, readers] of Object.entries(listed)) {
    if (!context.files.includes(doc)) {
      report.error(listFile, `docsReaders lists ${doc}, which doesn't exist. Remove its entry.`);
      continue;
    }
    for (const reader of readers.filter((name) => !readersByDoc.get(doc)?.has(name))) {
      report.error(
        listFile,
        `docsReaders lists ${reader} for ${doc}, but none of that package's tests read it. Remove ${reader} from its entry.`,
      );
    }
    for (const reader of readers) {
      checkTestInputs(context, report, doc, reader);
    }
  }
  return report;
}

/**
 * Fails when one of `reader`'s test tasks in its `turbo.json` (`test` and
 * each `test:…`) doesn't list `doc` as an input, or the file has none.
 */
function checkTestInputs(
  context: Pick<CheckContext, "files" | "packages" | "read">,
  report: Report,
  doc: string,
  reader: string,
): void {
  const directory = context.packages.find(({ manifest }) => manifest.name === reader)?.directory;
  if (directory === undefined) {
    return;
  }
  const turboFile = directory === "." ? "turbo.json" : `${directory}/turbo.json`;
  const input = `$TURBO_ROOT$/${doc}`;
  const tasks = context.files.includes(turboFile) ? testTasks(context.read(turboFile)) : [];
  if (tasks.length === 0) {
    report.error(
      turboFile,
      `${reader}'s tests read ${doc}, but ${turboFile} has no test task listing it as an input, so CI replays their cached result when only that doc changes. Add a "test" task with "inputs": ["$TURBO_DEFAULT$", "${input}"].`,
    );
    return;
  }
  for (const [task] of tasks.filter(([, inputs]) => !inputs.includes(input))) {
    report.error(
      turboFile,
      `${reader}'s tests read ${doc}, but the ${task} task in ${turboFile} doesn't list "${input}" as an input, so CI replays its cached result when only that doc changes. Add it to the task's inputs.`,
    );
  }
}

/** The test tasks in a `turbo.json`, with their inputs; none if it doesn't parse. */
function testTasks(text: string): [string, readonly unknown[]][] {
  let tasks: unknown;
  try {
    tasks = (JSON.parse(text) as { tasks?: unknown }).tasks;
  } catch {
    return [];
  }
  if (typeof tasks !== "object" || tasks === null) {
    return [];
  }
  return Object.entries(tasks)
    .filter(([name]) => name === "test" || name.startsWith("test:"))
    .map(([name, task]) => {
      const inputs = (task as { inputs?: unknown } | null)?.inputs;
      return [name, Array.isArray(inputs) ? inputs : []];
    });
}
