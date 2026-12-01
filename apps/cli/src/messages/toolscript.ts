import { defineMessages } from "./define.ts";
import { markPart, phrase } from "./phrase.ts";
import { countInWords } from "./words.ts";

/**
 * The sentences of `halonic toolscript` (HAL-17573). A problem's own words
 * come from the checker and are printed as they are, so `P4: eval is not
 * allowed in a ToolScript` reads the same everywhere. Wording not yet checked
 * by the copy reviewer.
 */
export const toolscriptMessages = defineMessages("toolscript", {
  summary: () => phrase`Check, build, explain and dry-run a ToolScript file`,
  checkSummary: () => phrase`Check a *.tool.ts file against the ToolScript profile`,
  buildSummary: () => phrase`Check a *.tool.ts file and write its artifact`,
  guideSummary: () => phrase`Print the numbered manual guide made from a script's header`,
  testSummary: () =>
    phrase`Run a script's header examples without sending anything, and list the calls it makes`,
  checkAction: () => phrase`check the script`,
  buildAction: () => phrase`build the script`,
  guideAction: () => phrase`make the guide`,
  testAction: () => phrase`dry-run the script`,

  registryOption: () =>
    phrase`A JSON file that gives the risk of capabilities the shipped catalog doesn't have, such as {"acme.set-variable@1": {"risk": "admin"}}.`,
  outOption: () =>
    phrase`The file to write the artifact to. By default the script's name with .artifact.json in place of .tool.ts.`,

  needsOneFile: (given: number) =>
    phrase`This command takes one *.tool.ts file, and you gave ${countInWords(given)}.`,
  cantRead: (file: string) => phrase`Couldn't read ${file}.`,
  badRegistry: (file: string) =>
    phrase`${file} isn't a JSON object of capability ids with a risk of routine, admin or irreversible.`,

  checked: (file: string) => phrase`${markPart("done")} ${file} follows the ToolScript profile`,
  problemsIn: (file: string, count: number) =>
    phrase`${markPart("failed")} ${file}: ${count} ${count === 1 ? "problem" : "problems"}`,
  problemLine: (line: number, column: number, text: string) =>
    phrase`  ${line}:${column}  ${text}`,
  built: (file: string, out: string) => phrase`${markPart("done")} Built ${file} into ${out}`,
  hashesLabel: () => phrase`Code hash`,

  noExamples: (file: string) =>
    phrase`${file} has no examples in its header, so there is nothing to run.`,
  exampleHeading: (name: string, matches: boolean) =>
    phrase`${markPart(matches ? "done" : "failed")} ${name}${matches ? "" : ": the calls differ from the header"}`,
  callLine: (position: number, capability: string, args: string) =>
    phrase`  ${position}. ${capability} ${args}`,
  noCalls: () => phrase`  No calls.`,
  expectedLine: (position: number, capability: string, args: string) =>
    phrase`  expected ${position}. ${capability} ${args}`,
  runFailed: (name: string, reason: string) =>
    phrase`${markPart("failed")} ${name}: the run stopped with ${reason}`,
  secretInput: () => phrase`(secret, never written down)`,
  guideInputsHeading: () => phrase`Have these ready:`,
  guideStepsHeading: () => phrase`Do these steps in order, signed in with your own account:`,
  sentNothing: () => phrase`Nothing was sent.`,
});
