import { join } from "node:path";
import { FileSandboxSettingStore } from "@halonicjs/adapter-fs-node";
import { SrtCanary } from "@halonicjs/adapter-sandbox-srt";
import {
  type LimitCode,
  type SandboxBackendId,
  SandboxChoiceService,
  type TrustCanary,
} from "@halonicjs/app";
import type { Sandbox } from "@halonicjs/ports";

/**
 * The folder of the person's choice in the profile, `sandbox`, where Studio's shell
 * keeps `sandbox-setting.json` (`agent_host_choice.rs`).
 */
const settingFolderName = "sandbox";

/** What the host knows about the backend it runs. */
export interface HostBackend {
  /** `srt-wsl` when the launcher says the host runs in Halonic's WSL distro, `srt` otherwise. */
  id: Extract<SandboxBackendId, "srt" | "srt-wsl">;
  sandbox: Pick<Sandbox, "check" | "open">;
  /** The trust canary; srt's own, with its boxes in the profile's `sandbox/canary` folder, by default. */
  canary?: TrustCanary;
}

/**
 * What each backend does not protect, as the design lists it (HAL-3779, 2.3):
 * native srt on Windows has the Windows limits, the others only the one every backend has.
 */
function limitsOf(id: HostBackend["id"], platform: string): LimitCode[] {
  if (id === "srt" && platform === "win32") {
    return [
      "project-folder-writable",
      "name-lookups-leave",
      "reads-open-by-default",
      "wsl-service-reachable",
      "schannel-tls-fails",
    ];
  }
  return ["project-folder-writable"];
}

/**
 * The choice service of this host (HAL-10796): the one backend it runs, with the
 * setting saved in the profile. Other backends, such as MXC or the distro's
 * host, are the choice of the host that runs them; Studio puts the answers together.
 */
export function hostSandboxChoice(
  backend: HostBackend,
  profileFolder: string,
  platform: string = process.platform,
): SandboxChoiceService {
  return new SandboxChoiceService({
    platform,
    backends: [
      {
        id: backend.id,
        offered: async () => true,
        sandbox: backend.sandbox,
        limits: limitsOf(backend.id, platform),
        canary:
          backend.canary ??
          new SrtCanary({ boxRoot: join(profileFolder, settingFolderName, "canary"), platform }),
      },
    ],
    settings: profileSandboxSettings(profileFolder),
  });
}

/** The person's sandbox choice in `profileFolder`, where Studio's shell saves it. */
export function profileSandboxSettings(profileFolder: string): FileSandboxSettingStore {
  return new FileSandboxSettingStore(join(profileFolder, settingFolderName));
}
