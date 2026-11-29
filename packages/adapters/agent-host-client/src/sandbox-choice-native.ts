import type { SandboxBackendId, SandboxBackendStatus, SandboxChoice } from "@halonicjs/app";

/**
 * Which host's answer a backend comes from (HAL-21778). On Windows the harnesses' host runs in
 * Halonic's WSL distro and answers `active`, the setting and `srt-wsl`; the messaging host beside
 * the shell runs natively and answers `srt` alone. Nothing else is taken from either, so no
 * backend is listed twice and only the harnesses' host says what runs.
 */
const distroBackend: SandboxBackendId = "srt-wsl";
const nativeBackend: SandboxBackendId = "srt";

/** One host's answer to the choice, or why it didn't give one. */
export type ChoiceAnswer = { ok: true; choice: SandboxChoice } | { ok: false; error: unknown };

/**
 * The choice the page shows on Windows, from the harnesses' host's answer (`distro`) and the
 * messaging host's (`native`). A host that didn't answer has its backend listed as
 * `check-failed`, with why in `missing`, so the other backend can still be picked; nothing runs
 * then, since only the harnesses' host says what runs.
 *
 * @throws the harnesses' host's error when neither host answered
 */
export function mergedChoice(distro: ChoiceAnswer, native: ChoiceAnswer): SandboxChoice {
  if (!distro.ok && !native.ok) throw distro.error;
  const distroEntry = distro.ok
    ? backendsOf(distro.choice, distroBackend)
    : [didNotAnswer(distroBackend, distro.error)];
  const nativeEntry = native.ok
    ? backendsOf(native.choice, nativeBackend)
    : [didNotAnswer(nativeBackend, native.error)];
  return {
    active: distro.ok ? distro.choice.active : null,
    setting: settingOf(distro, native),
    backends: [...distroEntry, ...nativeEntry],
  };
}

/** Both hosts read the same saved setting; the native one's stands in while the distro is down. */
function settingOf(distro: ChoiceAnswer, native: ChoiceAnswer): SandboxChoice["setting"] {
  if (distro.ok) return distro.choice.setting;
  return native.ok ? native.choice.setting : null;
}

function backendsOf(choice: SandboxChoice, id: SandboxBackendId): SandboxBackendStatus[] {
  return choice.backends.filter((backend) => backend.id === id);
}

/** A backend whose host didn't answer: off, as a failed check is, with the error for support. */
function didNotAnswer(id: SandboxBackendId, error: unknown): SandboxBackendStatus {
  return {
    id,
    offered: true,
    state: "check-failed",
    reason: "did-not-start",
    setup: null,
    missing: [error instanceof Error ? error.message : String(error)],
    limits: [],
    residuals: [],
  };
}
