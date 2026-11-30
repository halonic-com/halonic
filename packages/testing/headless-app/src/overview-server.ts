// Serves the headless Overview over this process's stdin and stdout with the app's stdio
// transport, for the test that drives a feature from another process (HAL-21561). It stops
// when stdin ends.
import { serveApp } from "@halonicjs/adapter-app-stdio";
import { bootOverview } from "./overview-scenario.ts";

const { app, stop } = bootOverview();
await serveApp({ app, input: process.stdin, output: process.stdout }).ended;
await stop();
