import { writeFile } from "node:fs/promises";
import { manifest as agentTools } from "../plugin/manifest.ts";
import { settingsShape } from "../plugin/settings-schema.ts";
import { manifest as seats } from "../seats/plugin/manifest.ts";

/**
 * pnpm --filter @halonicjs/tooling-paperclip released-settings-schema
 *
 * Writes both plugins' settings, as released, to
 * `src/plugin/settings-schema.released.json` (HAL-18132 item 9). Run it when a
 * release goes out, and in a pull request that renames a setting on purpose,
 * beside the migration that copies the old value across.
 */
const released = {
  agentTools: settingsShape(agentTools.instanceConfigSchema),
  seats: settingsShape(seats.instanceConfigSchema),
};
const path = new URL("../plugin/settings-schema.released.json", import.meta.url);
await writeFile(path, `${JSON.stringify(released, null, 2)}\n`);
console.log(`Wrote ${path.pathname.split("/").slice(-1)[0]}.`);
