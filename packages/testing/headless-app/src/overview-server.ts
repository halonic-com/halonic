// Serves the headless Overview over this process's stdin and stdout with the app's stdio
// transport, for the test that drives a feature from another process (HAL-21561). It stops
// when stdin ends; a failed stream is reported on stderr, since stdout carries only frames.
import { serveApp } from "@halonicjs/adapter-app-stdio";
import { bootOverview } from "./overview-scenario.ts";

const { app, stop } = bootOverview();
const error = await serveApp({ app, input: process.stdin, output: process.stdout }).ended;
await stop();
if (error !== undefined) {
  process.stderr.write(`The connection failed: ${error.message}\n`);
  process.exitCode = 1;
}
