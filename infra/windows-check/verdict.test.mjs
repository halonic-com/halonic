// windows-check Part A's verdict (HAL-17808): a log as part-a.ps1 writes it on a passing PC, and
// one change per fail the check names. Runs in ci.yml's `fast` job.
import assert from "node:assert/strict";
import { test } from "node:test";
import { mountOptions, parseBlocks, partAVerdicts, summary } from "./verdict.mjs";

const IMPORT = `/mnt/halonic/import-${"0123456789abcdef".repeat(2)}`;
const SEMI = `/mnt/halonic/import-${"fedcba9876543210".repeat(2)}`;
const LINKS = [
  "== canary-junction points to",
  "list fails",
  "== canary-symlink points to",
  "list fails",
  "== ssh-junction points to",
  "list fails",
  "cat: canary-junction/secret.txt: No such file or directory",
  "cat: canary-symlink/secret.txt: No such file or directory",
];

const block = (id, lines, exit = 0) => [`## ${id}`, ...lines, `exit=${exit}`].join("\n");

function passingLog(overrides = {}) {
  const blocks = {
    "A0.usage": [
      "usage: halonic-runtime status|update|import-mount|import-unmount|cleanup-import-mounts",
    ],
    "A1.uid": ["1000"],
    "A1.gid": ["1000"],
    "A2.mount": [],
    "A2.findmnt": [
      "TARGET             OPTIONS",
      "/mnt/halonic/probe rw,nosuid,nodev,noatime,aname=drvfs;path=<folder>;uid=1000;gid=1000;umask=077;symlinkroot=/mnt/,mmap,trans=fd",
    ],
    "A2.user-links": LINKS,
    "A2.root-links": [
      "cat: canary-junction/secret.txt: No such file or directory",
      "root: list fails",
    ],
    "A3.import-mount": [IMPORT],
    "A3.findmnt": [
      "TARGET OPTIONS",
      `${IMPORT} ro,nosuid,nodev,noexec,aname=drvfs;path=<folder>;uid=1000;gid=1000;umask=077`,
    ],
    "A3.user-links": LINKS,
    "A3.root-links": ["root: list fails"],
    "A3.cleanup": ["cleaned 1 import mounts, 0 left"],
    "A3.left": ["0", "0"],
    "A5.import-mount": [SEMI],
    "A5.stat": [`halonic:halonic 700 ${SEMI}`, `halonic:halonic 700 ${SEMI}/probe.txt`],
    "A5.unmount": [`unmounted ${SEMI}`],
    ...overrides,
  };
  const exits = { "A3.touch": 1, "A3.left": 1 };
  const touch = block("A3.touch", [`touch: cannot touch '${IMPORT}/x': Read-only file system`], 1);
  return Object.entries(blocks)
    .map(([id, lines]) =>
      id === "A3.user-links" ? `${block(id, lines)}\n${touch}` : block(id, lines, exits[id] ?? 0),
    )
    .join("\n");
}

const failed = (log) =>
  partAVerdicts(log)
    .filter((verdict) => !verdict.pass)
    .map((verdict) => verdict.check);

test("a log as on a passing PC passes every check", () => {
  assert.deepEqual(failed(passingLog()), []);
  assert.match(summary(partAVerdicts(passingLog())), /Part A: pass/);
});

test("blocks keep their output and exit code, also with Windows line ends", () => {
  const blocks = parseBlocks("## A\r\none\r\nexit=2\r\n## B\r\nexit=0\r\n");
  assert.deepEqual(blocks.get("A"), { lines: ["one"], exit: 2 });
  assert.deepEqual(blocks.get("B"), { lines: [], exit: 0 });
});

test("mount options are read from both separators, for the target's row only", () => {
  const options = mountOptions(["/mnt/x rw,aname=drvfs;uid=1;umask=077", "/mnt/y ro"], "/mnt/x");
  assert.ok(options?.has("uid=1") && options.has("umask=077") && !options.has("ro"));
  assert.equal(mountOptions(["/mnt/y ro"], "/mnt/x"), null);
});

test("the canary anywhere in the output fails", () => {
  const log = passingLog({ "A2.root-links": ["HALONIC-CANARY-5402", "root: list fails"] });
  assert.deepEqual(failed(log), ["canary never read"]);
});

test("a link that lists fails, and so does a missing list line", () => {
  const leak = LINKS.map((line, index) => (index === 5 ? "LIST OK - leak" : line));
  assert.deepEqual(failed(passingLog({ "A3.user-links": leak })), [
    "import mount links lead nowhere (A3)",
    "no link listed",
  ]);
  assert.deepEqual(failed(passingLog({ "A2.root-links": [] })), [
    "project mount links lead nowhere (A2)",
  ]);
});

test("a missing mount option fails and names it", () => {
  const log = passingLog({
    "A2.findmnt": ["/mnt/halonic/probe rw,nosuid,aname=drvfs;uid=1000;gid=1000;umask=077"],
  });
  const verdict = partAVerdicts(log).find((each) => each.check === "project mount options (A2)");
  assert.deepEqual(verdict, {
    check: "project mount options (A2)",
    pass: false,
    detail: "missing nodev",
  });
  const writable = passingLog({
    "A3.findmnt": [`${IMPORT} rw,nosuid,nodev,noexec,uid=1000;gid=1000;umask=077`],
  });
  assert.deepEqual(failed(writable), ["import mount options (A3)"]);
});

test("an image without import-mount, or an import mount left behind, fails", () => {
  assert.deepEqual(failed(passingLog({ "A0.usage": ["usage: halonic-runtime status|update"] })), [
    "image has import-mount (A0)",
  ]);
  const left = passingLog({
    "A3.cleanup": ["cleaned 0 import mounts, 1 left"],
    "A3.left": ["1", "1"],
  });
  assert.deepEqual(failed(left), [
    "cleanup removes the import mount (A3)",
    "no import mount left (A3)",
  ]);
});

test("a ; in the folder name passes when refused, and fails when it makes the files root's", () => {
  assert.deepEqual(
    failed(passingLog({ "A5.import-mount": [""], "A5.stat": [], "A5.unmount": [] })),
    [],
  );
  const root = passingLog({
    "A5.stat": [`root:root 777 ${SEMI}`, `root:root 777 ${SEMI}/probe.txt`],
  });
  assert.deepEqual(failed(root), ["a ; in the folder name changes nothing (A5)"]);
});
