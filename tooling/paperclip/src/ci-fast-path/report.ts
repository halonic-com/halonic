import { checkWorkflow, type PatternKey, type PatternReport } from "./checks.ts";
import { OPTIONS_PATH, parseOptions } from "./options.ts";
import { snippetsFor } from "./snippets.ts";
import { envList } from "./workflow.ts";

/** Reads one file of the repo by its path, or undefined when there is none. */
export type ReadRepoFile = (path: string) => Promise<string | undefined>;

export type FastPathReport =
  | { readonly kind: "not-opted-in" }
  | { readonly kind: "invalid"; readonly errors: readonly string[] }
  | {
      readonly kind: "checked";
      readonly workflow: string;
      readonly patterns: readonly (PatternReport & { readonly snippet?: string })[];
    };

/**
 * One repo's fast-path report (HAL-17911): its opt-in file, then each
 * pattern's check of the workflow it names, with the snippet to paste in
 * for a pattern that isn't wired yet. Used by the CLI; reads only through
 * `read`, so a local checkout and GitHub's contents API both work.
 */
export async function fastPathReport(read: ReadRepoFile): Promise<FastPathReport> {
  const raw = await read(OPTIONS_PATH);
  if (raw === undefined) return { kind: "not-opted-in" };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (error) {
    return { kind: "invalid", errors: [`${OPTIONS_PATH} isn't JSON: ${(error as Error).message}`] };
  }
  const parsed = parseOptions(json);
  if (!parsed.ok) return { kind: "invalid", errors: parsed.errors };
  const { options } = parsed;
  const workflow = await read(options.workflow);
  if (workflow === undefined)
    return { kind: "invalid", errors: [`There is no ${options.workflow}.`] };
  const snippets: Partial<Record<PatternKey, string>> = snippetsFor(options, {
    pullRequest: options.queueShards
      ? (envList(workflow, options.queueShards.pullRequestList) ?? [])
      : [],
    queue: options.queueShards ? (envList(workflow, options.queueShards.queueList) ?? []) : [],
  });
  const patterns = checkWorkflow(workflow, options).map((report) => {
    const snippet = snippets[report.pattern];
    return report.state === "missing" && snippet !== undefined ? { ...report, snippet } : report;
  });
  return { kind: "checked", workflow: options.workflow, patterns };
}

/** The report as lines for a person: one per pattern, its missing pieces and snippet below it. */
export function formatReport(report: FastPathReport): string {
  switch (report.kind) {
    case "not-opted-in":
      return `No ${OPTIONS_PATH}: this repo uses none of the CI fast-path patterns.`;
    case "invalid":
      return [`${OPTIONS_PATH} can't be used:`, ...report.errors.map((error) => `- ${error}`)].join(
        "\n",
      );
    case "checked":
      return report.patterns
        .flatMap((pattern) => [
          `${pattern.pattern}: ${pattern.state}`,
          ...pattern.missing.map((line) => `- ${line}`),
          ...(pattern.snippet ? ["", pattern.snippet] : []),
        ])
        .join("\n");
  }
}
