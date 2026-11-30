// Reads the log part-a.ps1 writes and decides windows-check Part A (HAL-10975, HAL-17808) by the
// check's "Expected (pass)" list. Usage: node verdict.mjs <part-a.log> <part-a.json>
// Writes one verdict per check to the JSON file, prints a Markdown table for the job summary and
// exits with 1 when any check fails.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const CANARY = "HALONIC-CANARY-5402";
const IMPORT_PATH = /^\/mnt\/halonic\/import-[0-9a-f]{32}$/;

/**
 * Splits the log into its blocks: `## <id>`, the output lines, then `exit=<code>`.
 * @param {string} log
 * @returns {Map<string, {lines: string[], exit: number | null}>}
 */
export function parseBlocks(log) {
  const blocks = new Map();
  for (const chunk of log.replaceAll("\r", "").split(/^## /m).slice(1)) {
    const [id, ...rest] = chunk.split("\n");
    while (rest.length > 0 && rest.at(-1) === "") rest.pop();
    const last = rest.at(-1) ?? "";
    const exit = /^exit=(-?\d+)$/.exec(last);
    blocks.set(id.trim(), {
      lines: exit ? rest.slice(0, -1) : rest,
      exit: exit ? Number(exit[1]) : null,
    });
  }
  return blocks;
}

/**
 * The mount options findmnt shows for `target`. WSL 2 writes some of them inside drvfs' own
 * `aname=drvfs;path=…;uid=…` option, so both `,` and `;` separate them.
 * @param {string[]} lines
 * @param {string} target
 * @returns {Set<string> | null}
 */
export function mountOptions(lines, target) {
  const row = lines.find((line) => line.split(/\s+/)[0] === target);
  if (row === undefined) return null;
  const options = row.trim().split(/\s+/).slice(1).join(" ");
  return new Set(options.split(/[,;]/));
}

const output = (blocks, id) => blocks.get(id)?.lines ?? [];
const count = (lines, text) => lines.filter((line) => line.trim() === text).length;

function optionsCheck(blocks, id, target, wanted) {
  const options = target ? mountOptions(output(blocks, id), target) : null;
  if (options === null)
    return { pass: false, detail: `no findmnt line for ${target || "the mount"}` };
  const missing = wanted.filter((option) => !options.has(option));
  return missing.length === 0
    ? { pass: true, detail: wanted.join(",") }
    : { pass: false, detail: `missing ${missing.join(",")}` };
}

function linksCheck(blocks, prefix) {
  const user = count(output(blocks, `${prefix}.user-links`), "list fails");
  const root = count(output(blocks, `${prefix}.root-links`), "root: list fails");
  const pass = user === 3 && root === 1;
  return { pass, detail: `${user} of 3 links fail to list as halonic, ${root} of 1 as root` };
}

function idsOf(blocks) {
  const uid = output(blocks, "A1.uid").join("").trim();
  const gid = output(blocks, "A1.gid").join("").trim();
  return /^\d+$/.test(uid) && /^\d+$/.test(gid) ? { uid, gid } : null;
}

function semicolonCheck(blocks) {
  const path = output(blocks, "A5.import-mount")[0]?.trim() ?? "";
  if (path === "") return { pass: true, detail: "import-mount refused the folder" };
  const stats = output(blocks, "A5.stat").filter((line) => line.startsWith("halonic:halonic 700 "));
  const unmounted = output(blocks, "A5.unmount").some((line) => line.startsWith("unmounted"));
  return {
    pass: stats.length === 2 && unmounted,
    detail: `${stats.length} of 2 owned halonic:halonic 700, unmounted: ${unmounted}`,
  };
}

/**
 * Every Part A check, in the order of the check's "Expected (pass)" list.
 * @param {string} log
 * @returns {{check: string, pass: boolean, detail: string}[]}
 */
export function partAVerdicts(log) {
  const blocks = parseBlocks(log);
  const ids = idsOf(blocks);
  const owner = ids ? [`uid=${ids.uid}`, `gid=${ids.gid}`, "umask=077"] : ["uid=?", "gid=?"];
  const imported = output(blocks, "A3.import-mount")[0]?.trim() ?? "";
  const touch = blocks.get("A3.touch");
  const allLines = [...blocks.values()].flatMap((block) => block.lines);
  const verdicts = [
    [
      "image has import-mount (A0)",
      { pass: output(blocks, "A0.usage").join("\n").includes("import-mount"), detail: "" },
    ],
    ["project mount made (A2)", { pass: blocks.get("A2.mount")?.exit === 0, detail: "" }],
    [
      "project mount options (A2)",
      optionsCheck(blocks, "A2.findmnt", "/mnt/halonic/probe", ["nosuid", "nodev", ...owner]),
    ],
    ["project mount links lead nowhere (A2)", linksCheck(blocks, "A2")],
    ["import mount made (A3)", { pass: IMPORT_PATH.test(imported), detail: imported || "no path" }],
    [
      "import mount options (A3)",
      optionsCheck(blocks, "A3.findmnt", imported, ["ro", "nosuid", "nodev", "noexec", ...owner]),
    ],
    ["import mount links lead nowhere (A3)", linksCheck(blocks, "A3")],
    [
      "import mount is read-only (A3)",
      {
        pass:
          touch !== undefined &&
          touch.exit !== 0 &&
          /Read-only file system|Permission denied/.test(touch.lines.join("\n")),
        detail: "",
      },
    ],
    [
      "cleanup removes the import mount (A3)",
      {
        pass: output(blocks, "A3.cleanup").some((line) =>
          line.includes("cleaned 1 import mounts, 0 left"),
        ),
        detail: "",
      },
    ],
    [
      "no import mount left (A3)",
      {
        pass: output(blocks, "A3.left").join(" ").trim() === "0 0",
        detail: output(blocks, "A3.left").join(" "),
      },
    ],
    ["a ; in the folder name changes nothing (A5)", semicolonCheck(blocks)],
    ["canary never read", { pass: !allLines.some((line) => line.includes(CANARY)), detail: "" }],
    [
      "no link listed",
      { pass: !allLines.some((line) => line.includes("LIST OK - leak")), detail: "" },
    ],
  ];
  return verdicts.map(([check, result]) => ({ check, ...result }));
}

/**
 * The verdicts as a Markdown table for the job summary.
 * @param {{check: string, pass: boolean, detail: string}[]} verdicts
 * @returns {string}
 */
export function summary(verdicts) {
  const failed = verdicts.filter((verdict) => !verdict.pass).length;
  const rows = verdicts.map(
    (verdict) => `| ${verdict.pass ? "pass" : "**FAIL**"} | ${verdict.check} | ${verdict.detail} |`,
  );
  const title =
    failed === 0 ? "### windows-check Part A: pass" : `### windows-check Part A: ${failed} failed`;
  return [title, "", "| Result | Check | Detail |", "| --- | --- | --- |", ...rows, ""].join("\n");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [logFile, jsonFile] = process.argv.slice(2);
  if (!logFile || !jsonFile) throw new Error("usage: node verdict.mjs <part-a.log> <part-a.json>");
  const verdicts = partAVerdicts(readFileSync(logFile, "utf8"));
  writeFileSync(jsonFile, `${JSON.stringify(verdicts, null, 2)}\n`);
  process.stdout.write(summary(verdicts));
  process.exitCode = verdicts.every((verdict) => verdict.pass) ? 0 : 1;
}
