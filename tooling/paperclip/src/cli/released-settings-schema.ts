import { writeFile } from "node:fs/promises";
import { manifest as agentTools } from "../plugin/manifest.ts";
import { settingsShape } from "../plugin/settings-schema.ts";
import { manifest as seats } from "../seats/plugin/manifest.ts";

/**
 * pnpm --filter @halonicjs/tooling-paperclip released-settings-schema
 *
 * Writes both plugins' settings to `src/plugin/settings-schema.released.json`
 * (HAL-18132 item 9). Builds of `main` ship without a version bump, so run it
 * in every pull request that adds a setting or changes how one is recorded
 * (an enum value, a default, the required flag), and in one that renames or drops
 * a setting on purpose, beside the migration that copies the old value across.
 */
const released = {
  agentTools: settingsShape(agentTools.instanceConfigSchema),
  seats: settingsShape(seats.instanceConfigSchema),
};
const path = new URL("../plugin/settings-schema.released.json", import.meta.url);
await writeFile(path, `${JSON.stringify(released, null, 2)}\n`);
console.log(`Wrote ${path.pathname.split("/").slice(-1)[0]}.`);
