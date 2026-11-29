import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bundleEntry, executableName, seaConfig } from "../src/build/build-sea.ts";
import { collectPayload, payloadManifest, withHostBundle } from "../src/build/payload.ts";
import { signatureState, withoutSignature } from "../src/build/pe-signature.ts";

/**
 * `pnpm build:sea`: writes `dist/halonic-agent-host` (`.exe` on Windows), with
 * the files the host runs from embedded in it, and prints its size.
 */

const packageDirectory = join(import.meta.dirname, "..");
const dist = join(packageDirectory, "dist");
const { version } = JSON.parse(readFileSync(join(packageDirectory, "package.json"), "utf8")) as {
  version: string;
};
mkdirSync(dist, { recursive: true });
const repoRoot = join(packageDirectory, "..", "..");
// The integration runner is one built file, which no import reaches: `pnpm build:sea` builds it first.
const runnerFile = "packages/adapters/integration-runner/dist/runner.mjs";
// The host and our packages as one file, so a launch loads one module, not thousands
// (HAL-21483). `pnpm build:sea` bundles it first, with esbuild.config.ts.
const hostFile = "apps/agent-host/dist/host.mjs";
const payload = withHostBundle(
  collectPayload(packageDirectory, repoRoot, [runnerFile]),
  hostFile,
  join(repoRoot, hostFile),
);
const manifest = payloadManifest(payload, {
  entry: hostFile,
  // sandbox-srt starts srt's command line with `process.execPath`, which is this executable,
  // and the plugin backend starts the integration runner the same way.
  programs: ["node_modules/@anthropic-ai/sandbox-runtime/dist/cli.js", runnerFile],
});
const bundle = join(dist, "main.mjs");
const output = join(dist, executableName(process.platform));
writeFileSync(
  bundle,
  bundleEntry(readFileSync(join(packageDirectory, "src/main.ts"), "utf8"), {
    HALONIC_AGENT_HOST_VERSION: version,
    HALONIC_AGENT_HOST_PAYLOAD: manifest,
  }),
);
// Node's node.exe is signed, and injecting into it would leave its security directory
// pointing at bytes that are no longer a signature, which Windows treats as a broken
// signature rather than none. So build on a copy with the signature removed, as Node's
// single-executable guide says (HAL-20055). Our own programs ship unsigned (HAL-16758).
let base: string | undefined;
if (process.platform === "win32") {
  base = join(dist, "node-unsigned.exe");
  writeFileSync(base, withoutSignature(readFileSync(process.execPath)));
}
const config = join(dist, "sea-config.json");
writeFileSync(config, seaConfig(bundle, output, payload, base));
execFileSync(process.execPath, ["--build-sea", config], { stdio: "inherit" });
if (base !== undefined) {
  if (signatureState(readFileSync(output)).kind !== "none") {
    throw new Error(`${output} has a security directory; it must be empty (HAL-20055)`);
  }
  console.log(`${output}: empty security directory, no signature.`);
}
// macOS refuses to run a changed binary with an invalid signature, so give it an ad-hoc one.
// The real signing identity comes with the release work.
if (process.platform === "darwin") {
  execFileSync("codesign", ["--force", "--sign", "-", output], { stdio: "inherit" });
}
console.log(
  `Built ${output} (${statSync(output).size} bytes, ${manifest.files.length} payload files).`,
);
