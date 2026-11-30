// This package's service keys, apart from `api.ts` so a feature's `feature.ts` reaches them
// without the screens `api.ts` also exports. It is the `./service-keys` entry point and must stay
// React-free: a feature that wants these services boots headless (HAL-21562).
import { type HostSettings, hostSettingsKey, type ServiceKey } from "@halonicjs/app";

/**
 * The settings kept where Halonic runs, for every workspace on that computer: the Assistant's and
 * the sandbox default. The app makes one `HostSettings` over the profile's store, loads it, and
 * gives it to every workspace (`settings.ai-agent-prefs`).
 */
export const HostSettingsService: ServiceKey<HostSettings> = hostSettingsKey;
