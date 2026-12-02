import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { buildToolScript, checkToolScript } from "@halonicjs/adapter-toolscript-check";
import { type CliCommand, type CommandInput, UsageError } from "../../command.ts";
import { exitCode } from "../../exit-code.ts";
import { type Phrase, phrase } from "../../messages/phrase.ts";
import { toolscriptMessages as words } from "../../messages/toolscript.ts";
import { shownPath } from "../../shown-path.ts";
import { webCryptoDigest } from "../../workspace-runs.ts";
import { exampleLines } from "./examples.ts";
import { guideLines } from "./guide.ts";
import { riskTable } from "./registry.ts";

const registryOption = {
  type: "string",
  valueName: "file",
  description: words.registryOption(),
} as const;

/** The one file a subcommand works on. */
function oneFile(input: CommandInput): string {
  if (input.positionals.length !== 1)
    throw new UsageError(words.needsOneFile(input.positionals.length));
  return input.positionals[0] ?? "";
}

function registryFile(input: CommandInput): string | undefined {
  const value = input.options["registry"];
  return typeof value === "string" ? value : undefined;
}

async function source(cwd: string, file: string): Promise<string> {
  return readFile(resolve(cwd, file), "utf8");
}

/** Reads the script and the risk table both a check and a build need; the refusal lines when either is unusable. */
async function prepared(input: CommandInput, cwd: string) {
  const file = oneFile(input);
  const table = await riskTable(cwd, registryFile(input));
  if (!table.ok) {
    return { refused: [words.badRegistry(table.file).phrase] } as const;
  }
  const options = { fileName: file, riskOf: (reference: string) => table.risks.get(reference) };
  return { file, text: await source(cwd, file), table: table.risks, options } as const;
}

function problemLines(
  file: string,
  problems: readonly { line: number; column: number; message: string }[],
): Phrase[] {
  return [
    words.problemsIn(file, problems.length).phrase,
    ...problems.map(
      (problem) => words.problemLine(problem.line, problem.column, problem.message).phrase,
    ),
  ];
}

const checkSubcommand: CliCommand = {
  name: "check",
  usage: "<file> [--registry <file>]",
  takesArguments: true,
  summary: words.checkSummary(),
  action: () => words.checkAction(),
  options: { registry: registryOption },
  async run(input, context) {
    const setup = await prepared(input, context.cwd);
    if ("refused" in setup)
      return { exitCode: exitCode.failed, lines: setup.refused, json: { registry: "refused" } };
    const result = checkToolScript(setup.text, setup.options);
    if (result.ok) {
      return {
        exitCode: exitCode.ok,
        lines: [words.checked(setup.file).phrase],
        json: { file: setup.file, problems: [] },
      };
    }
    return {
      exitCode: exitCode.failed,
      lines: problemLines(setup.file, result.problems),
      json: { file: setup.file, problems: result.problems },
    };
  },
};

const buildSubcommand: CliCommand = {
  name: "build",
  usage: "<file> [--registry <file>] [--out <file>]",
  takesArguments: true,
  summary: words.buildSummary(),
  action: () => words.buildAction(),
  options: {
    registry: registryOption,
    out: { type: "string", valueName: "file", description: words.outOption() },
  },
  async run(input, context) {
    const setup = await prepared(input, context.cwd);
    if ("refused" in setup)
      return { exitCode: exitCode.failed, lines: setup.refused, json: { registry: "refused" } };
    const built = await buildToolScript(setup.text, { ...setup.options, digest: webCryptoDigest });
    if (!built.ok) {
      return {
        exitCode: exitCode.failed,
        lines: problemLines(setup.file, built.problems),
        json: { file: setup.file, problems: built.problems },
      };
    }
    const given = input.options["out"];
    const out =
      typeof given === "string" ? given : setup.file.replace(/(\.tool)?\.ts$/, ".artifact.json");
    await writeFile(resolve(context.cwd, out), `${JSON.stringify(built.artifact, null, 2)}\n`);
    const shown = shownPath(context.cwd, resolve(context.cwd, out));
    return {
      exitCode: exitCode.ok,
      lines: [
        words.built(setup.file, shown).phrase,
        phrase`${words.hashesLabel().phrase}: ${built.artifact.codeHash}`,
      ],
      json: { file: setup.file, out: shown, codeHash: built.artifact.codeHash },
    };
  },
};

const guideSubcommand: CliCommand = {
  name: "guide",
  usage: "<file> [--registry <file>]",
  takesArguments: true,
  summary: words.guideSummary(),
  action: () => words.guideAction(),
  options: { registry: registryOption },
  async run(input, context) {
    const setup = await prepared(input, context.cwd);
    if ("refused" in setup)
      return { exitCode: exitCode.failed, lines: setup.refused, json: { registry: "refused" } };
    const result = checkToolScript(setup.text, setup.options);
    if (!result.ok) {
      return {
        exitCode: exitCode.failed,
        lines: problemLines(setup.file, result.problems),
        json: { file: setup.file, problems: result.problems },
      };
    }
    const lines = guideLines(result.header);
    return {
      exitCode: exitCode.ok,
      lines: lines.map((line) => phrase`${line}`),
      json: { file: setup.file, guide: lines },
    };
  },
};

const testSubcommand: CliCommand = {
  name: "test",
  usage: "<file> [--registry <file>]",
  takesArguments: true,
  summary: words.testSummary(),
  action: () => words.testAction(),
  options: { registry: registryOption },
  async run(input, context) {
    const setup = await prepared(input, context.cwd);
    if ("refused" in setup)
      return { exitCode: exitCode.failed, lines: setup.refused, json: { registry: "refused" } };
    const built = await buildToolScript(setup.text, { ...setup.options, digest: webCryptoDigest });
    if (!built.ok) {
      return {
        exitCode: exitCode.failed,
        lines: problemLines(setup.file, built.problems),
        json: { file: setup.file, problems: built.problems },
      };
    }
    return exampleLines(setup.file, built.artifact, setup.table);
  },
};

/** `halonic toolscript check|build|guide|test <file>`: thin commands over the ToolScript packages (HAL-17573). */
export const toolscriptCommand: CliCommand = {
  name: "toolscript",
  usage: "",
  summary: words.summary(),
  options: {},
  subcommands: [checkSubcommand, buildSubcommand, guideSubcommand, testSubcommand],
};
