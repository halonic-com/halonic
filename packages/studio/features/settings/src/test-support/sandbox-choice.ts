import type { SandboxBackendId, SandboxBackendStatus, SandboxChoice } from "@halonicjs/app";

/** Sandbox in WSL as the host reports it, `available` unless `over` says otherwise. */
export const wsl = (over: Partial<SandboxBackendStatus> = {}): SandboxBackendStatus => ({
  id: "srt-wsl",
  offered: true,
  state: "available",
  reason: null,
  setup: null,
  missing: [],
  limits: [],
  residuals: [],
  ...over,
});

/** The engine's choice with `saved` as the person's setting. */
export function choiceWith(
  saved: SandboxBackendId | "none" | null,
  backends: SandboxBackendStatus[] = [wsl()],
): SandboxChoice {
  const chosenAt = "2026-11-29T09:00:00.000Z";
  let setting: SandboxChoice["setting"] = null;
  if (saved === "none") setting = { backend: "none", chosenAt, appVersion: "1.0.0" };
  else if (saved !== null) setting = { backend: saved, chosenAt };
  return { active: null, setting, backends };
}
