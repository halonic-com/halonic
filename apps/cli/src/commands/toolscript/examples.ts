import type { Artifact } from "@halonicjs/toolscript";
import type { CommandResult } from "../../command.ts";
import { exitCode } from "../../exit-code.ts";
import { phrase, type Phrase } from "../../messages/phrase.ts";
import { toolscriptMessages as words } from "../../messages/toolscript.ts";
import { dryRun, type RecordedCall } from "./dry-run.ts";
import type { RiskTable } from "./registry.ts";

function sameCalls(
  expected: readonly { capability: string; arguments: unknown }[],
  actual: readonly RecordedCall[],
): boolean {
  return JSON.stringify(expected) === JSON.stringify(actual);
}

function callLines(
  calls: readonly { capability: string; arguments: unknown }[],
  expected: boolean,
): Phrase[] {
  if (calls.length === 0) return expected ? [] : [words.noCalls().phrase];
  const line = expected ? words.expectedLine : words.callLine;
  return calls.map(
    (call, index) => line(index + 1, call.capability, JSON.stringify(call.arguments)).phrase,
  );
}

/**
 * Dry-runs every header example of a built script and lists the calls each
 * made next to the calls the header expects. Nothing is sent: the
 * capabilities only write their arguments down.
 */
export async function exampleLines(
  file: string,
  artifact: Artifact,
  risks: RiskTable,
): Promise<CommandResult> {
  const examples = artifact.header.examples ?? [];
  if (examples.length === 0) {
    return {
      exitCode: exitCode.failed,
      lines: [words.noExamples(file).phrase],
      json: { file, examples: [] },
    };
  }
  const lines: Phrase[] = [];
  const results: unknown[] = [];
  let failed = false;
  for (const [index, example] of examples.entries()) {
    const run = await dryRun(artifact, risks, example.input, `dry-run-${index + 1}`);
    if (!run.ok) {
      failed = true;
      lines.push(words.runFailed(example.name, run.reason).phrase);
      results.push({ name: example.name, ok: false, reason: run.reason });
      continue;
    }
    const matches = sameCalls(example.calls, run.calls);
    failed ||= !matches;
    lines.push(words.exampleHeading(example.name, matches).phrase, ...callLines(run.calls, false));
    if (!matches) lines.push(...callLines(example.calls, true));
    results.push({ name: example.name, ok: matches, calls: run.calls });
  }
  lines.push(phrase``, words.sentNothing().phrase);
  return {
    exitCode: failed ? exitCode.failed : exitCode.ok,
    lines,
    json: { file, examples: results },
  };
}
