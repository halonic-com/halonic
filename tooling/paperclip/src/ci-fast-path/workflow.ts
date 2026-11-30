/**
 * Reads a GitHub Actions workflow as text, the way `tooling/check`'s wiring
 * tests read `ci.yml`: jobs at two spaces under `jobs:`, their fields at four.
 * No YAML library: the plugin has none, and the checks need only these lines.
 */

export interface Job {
  readonly key: string;
  /** The job's lines, from its key to the next job's. */
  readonly text: string;
}

/** One job, or undefined when the workflow has none by that key. */
export function findJob(workflow: string, key: string): Job | undefined {
  const jobsAt = workflow.search(/^jobs:\s*$/m);
  if (jobsAt === -1) return undefined;
  const jobs = workflow.slice(jobsAt);
  const start = jobs.indexOf(`\n  ${key}:\n`);
  if (start === -1) return undefined;
  const next = /\n {2}[A-Za-z_][\w-]*:\s*\n/g;
  next.lastIndex = start + 1;
  const end = next.exec(jobs)?.index ?? jobs.length;
  return { key, text: jobs.slice(start, end) };
}

/** A job's top-level `key: value`, such as its `if` or `runs-on`. */
export function field(job: Job, key: string): string | undefined {
  return new RegExp(`^ {4}${key}: *(.+)$`, "m").exec(job.text)?.[1]?.trim();
}

/** The name the run shows for a job: its `name`, or its key without one. */
export function displayName(job: Job): string {
  const name = field(job, "name") ?? job.key;
  return name.replace(/^(["'])(.*)\1$/, "$2");
}

/**
 * The jobs a job needs, written inline (`needs: a` or `needs: [a, b]`), as a
 * bracketed list over several lines, or as a `- a` list.
 */
export function needsOf(job: Job): readonly string[] {
  const lines = job.text.split("\n");
  const at = lines.findIndex((line) => /^ {4}needs:/.test(line));
  if (at === -1) return [];
  const words: string[] = [lines[at]?.replace(/^ {4}needs:/, "") ?? ""];
  for (const line of lines.slice(at + 1)) {
    if (!/^ {5,}\S/.test(line)) break;
    words.push(line);
  }
  return words
    .map((line) => line.replace(/#.*$/, ""))
    .join(" ")
    .replace(/[[\],]/g, " ")
    .split(/\s+/)
    .filter((word) => word !== "" && word !== "-");
}

/**
 * A workflow-level `env` list written as a block (`NAME: |`), one line per
 * entry, each line's first word its name.
 */
export function envList(workflow: string, name: string): readonly string[] | undefined {
  const lines = workflow.split("\n");
  const at = lines.indexOf(`  ${name}: |`);
  if (at === -1) return undefined;
  const names: string[] = [];
  for (const line of lines.slice(at + 1)) {
    if (!/^ {4}\S/.test(line)) break;
    const first = line.trim().split(/\s+/)[0];
    if (first !== undefined) names.push(first);
  }
  return names;
}

/**
 * A job's text with a shell's `'"'"'` (a quote inside a single-quoted string)
 * read back as `'`, so a job name with an apostrophe is found in a script.
 */
export function shellText(job: Job): string {
  return job.text.replaceAll(`'"'"'`, "'");
}
