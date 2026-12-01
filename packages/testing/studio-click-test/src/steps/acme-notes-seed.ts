import { acmeNotesPerl } from "../acme-notes-mcp.ts";
import type { DemoFiles } from "../runner.ts";

// The demo's Acme notes connector (HAL-22236): a stdio MCP program the click test ships, whose one
// tool nobody approved, given to the Reporter so Weekly report's run leaves that tool waiting.

/** The connector's file in the demo, and its id. */
export const acmeNotesFile = "library/connectors/acme-notes.connector.yaml";

/** The folder the connector's file is in, which the demo has no other file in. */
const connectorsFolder = "library/connectors";

/** The connector's name, as the Library lists it. */
export const acmeNotesName = "Acme notes";

/** The Reporter's file in the demo: Weekly report's agent. */
export const reporterFile = "hubs/reports/agents/reporter.agent.yaml";

/** The line the seed adds to the Reporter's file, without its line end. */
const reporterLine = "connectors: [acme-notes]";

/** How the connector starts its program: a command and its arguments. */
export interface AcmeNotesProgram {
  readonly command: string;
  readonly args: readonly string[];
}

/**
 * Perl with the server's program as its argument. On Windows only the agent host starts a
 * connector, and it runs in Halonic's WSL distro (run 46557466573), where there is no Node and
 * the runner's checkout isn't there; Debian's Perl is.
 */
export const acmeNotesProgram: AcmeNotesProgram = { command: "perl", args: ["-e", acmeNotesPerl] };

/**
 * The connector's file. The command and arguments go in as JSON strings, which YAML reads as
 * double-quoted strings, so the program's backslashes, quotes and line ends stay as they are.
 */
export function acmeNotesText(program: AcmeNotesProgram): string {
  return [
    "id: acme-notes",
    `name: ${acmeNotesName}`,
    "description: The click test's notes server. Its one tool waits for your approval.",
    "transport:",
    "  stdio:",
    `    command: ${JSON.stringify(program.command)}`,
    `    args: ${JSON.stringify(program.args)}`,
    "",
  ].join("\n");
}

/**
 * The Reporter's file with the connector added at its end, in the line ends it has (CRLF on a
 * Windows checkout), or undefined when it already names connectors, which the seed won't change.
 */
export function withAcmeNotes(reporter: string): string | undefined {
  if (/^connectors:/m.test(reporter)) return undefined;
  const end = reporter.includes("\r\n") ? "\r\n" : "\n";
  const body = reporter.endsWith(end) ? reporter : `${reporter}${end}`;
  return `${body}${reporterLine}${end}`;
}

/** The Reporter's file without the line {@link withAcmeNotes} added; the same text when it has none. */
export function withoutAcmeNotes(reporter: string): string {
  return reporter.replace(new RegExp(`^${escaped(reporterLine)}\\r?\\n?`, "m"), "");
}

/**
 * Writes the connector and gives it to the Reporter. Resolves to why it couldn't, or undefined
 * once both files are written.
 */
export async function seedAcmeNotes(
  files: DemoFiles,
  program: AcmeNotesProgram = acmeNotesProgram,
): Promise<string | undefined> {
  const reporter = withAcmeNotes(await files.read(reporterFile));
  if (reporter === undefined) return `The demo's ${reporterFile} already names connectors.`;
  await files.write(acmeNotesFile, acmeNotesText(program));
  await files.write(reporterFile, reporter);
  return undefined;
}

/**
 * Takes the connector away again: the Reporter's line first, then the connector's file and the
 * `library/connectors/` folder the seed made for it, when nothing else is in it.
 */
export async function removeAcmeNotes(files: DemoFiles): Promise<void> {
  const reporter = await files.read(reporterFile);
  const restored = withoutAcmeNotes(reporter);
  if (restored !== reporter) await files.write(reporterFile, restored);
  await files.remove(acmeNotesFile);
  await files.removeEmptyFolder(connectorsFolder);
}

function escaped(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
