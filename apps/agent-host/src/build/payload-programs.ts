/**
 * The integration runner is one built file, which no import reaches:
 * `pnpm build:sea` builds it first.
 */
export const integrationRunnerFile = "packages/adapters/integration-runner/dist/runner.mjs";

/**
 * The payload files the executable runs as Node programs (see
 * `PayloadManifest.programs`). Each is started with `process.execPath`,
 * which is the executable itself: sandbox-srt starts srt's command line and
 * its trust canary's probe program, and the plugin backend starts the
 * integration runner. A program missing here never runs in the shipped host.
 */
export const payloadPrograms: readonly string[] = [
  "node_modules/@anthropic-ai/sandbox-runtime/dist/cli.js",
  "packages/adapters/sandbox-srt/src/canary-probe-program.cjs",
  integrationRunnerFile,
];
