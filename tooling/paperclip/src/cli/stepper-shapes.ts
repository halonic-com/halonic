import { readFile } from "node:fs/promises";
import { runStepperShapes } from "../stepper-shapes/run.ts";

/**
 * pnpm --filter @halonicjs/tooling-paperclip stepper-shapes [--from <file>] [--open-tasks HAL-17488]
 *
 * Prints the stepper shapes seen 3 or more times (architecture note on
 * HAL-17491, 7.5). With `--from` it reads a file of finished requests, such
 * as the invented `acme` fixture; otherwise it reads our board with the key
 * from `PAPERCLIP_API_KEY` (never an argument).
 */
const output = await runStepperShapes({
  args: process.argv.slice(2),
  env: process.env,
  readFile: (path) => readFile(path, "utf8"),
  fetch,
});
if (output.exitCode === 0) console.log(output.text);
else console.error(output.text);
process.exitCode = output.exitCode;
