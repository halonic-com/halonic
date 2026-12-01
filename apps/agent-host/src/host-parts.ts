import { claudeCodeHarness } from "@halonicjs/adapter-harness-claude-code";
import { codexHarness } from "@halonicjs/adapter-harness-codex";
import { opencodeHarness } from "@halonicjs/adapter-harness-opencode";
import { createProgramProbe } from "@halonicjs/adapter-sandbox-host";
import { WSL_SHARED_FOLDERS } from "@halonicjs/adapter-sandbox-srt";
import { FileSecretStore } from "@halonicjs/adapter-secrets-file";
import type { Harness, SecretStore } from "@halonicjs/ports";
import { type ProfileFolder, secretsFile } from "@halonicjs/profile";
import {
  confirmerKeyRegistration,
  type HostApprovalRoutes,
  hostApprovalRoutes,
} from "./approvals/host-approvals.ts";
import type { ConnectorTable } from "./connector/connector-table.ts";
import { requestLogRoutes } from "./integration-log/request-log-routes.ts";
import { type HostMessaging, hostMessaging } from "./messaging/host-messaging.ts";
import { hostWslRemover, type WslRemover } from "./sandbox/wsl-remove-host.ts";
import type { HostKeychain } from "./secrets/host-keychain.ts";
import {
  closeOpenedWorkspace,
  openWorkspaceReporting,
  realRootsOf,
} from "./server/opened-workspaces.ts";
import type { HostConnection } from "./stdio/frame-stream.ts";
import { ShellChannel } from "./stdio/shell-channel.ts";
import { hostToolApprovalRoutes } from "./tool-approval/tool-approval-routes.ts";

// The small parts `host.ts` puts together, kept here so that file stays short.

/** Closes a workspace's connectors before its program copies are swept, logging each that failed. */
export function connectorStopperOf(
  table: ConnectorTable,
  log: (text: string) => void,
): (workspace: string) => Promise<void> {
  return async (workspace) => {
    for (const failure of await table.closeWorkspace(workspace)) {
      log(`A connector couldn't be closed before its program copy was swept: ${failure}\n`);
    }
  };
}

/** Removes the WSL setup; not served without a profile, nor inside the distro, which has no `wsl.exe`. */
export function wslRemoverOf(
  profileFolder: string | undefined,
  sharedFolders: readonly string[],
): WslRemover | undefined {
  if (profileFolder === undefined || sharedFolders.length > 0) return undefined;
  return hostWslRemover(profileFolder);
}

/** The folders every session denies: the WSL distro's shared ones when the launcher says the host runs there. */
export function sharedFoldersOf(args: readonly string[]): readonly string[] {
  return args.includes("--wsl-shared-folders") ? WSL_SHARED_FOLDERS : [];
}

/** The value after `name` in `args`, when there is one. */
export function argumentAfter(args: readonly string[], name: string): string | undefined {
  const at = args.indexOf(name);
  return at === -1 ? undefined : args[at + 1];
}

/** Where the host's own secrets are kept: the keychain when Studio answers for them, the profile's secrets file otherwise. */
export function hostSecretsOf(
  keychain: HostKeychain | undefined,
  profile: ProfileFolder,
): SecretStore {
  return keychain?.secrets ?? new FileSecretStore(secretsFile(profile));
}

/** Writes `text` to standard error, for a person to read. */
export function logToError(text: string): void {
  process.stderr.write(text);
}

/** The harnesses the host runs: Claude Code, Codex and OpenCode, found with this computer's launcher. */
export function hostHarnesses(version: string): Harness[] {
  const probe = createProgramProbe();
  return [
    claudeCodeHarness({ probe }),
    codexHarness({ probe, halonicVersion: version }),
    opencodeHarness({ probe }),
  ];
}

/**
 * The host's connection id 0 when Studio's shell answers for its secrets
 * (`--keychain-relay`): the secrets channel, and the shell's notices of
 * folders the person opened, which join `workspaceRoots` (requirement
 * `agent-host.opened-workspaces`) until it closes them. A closed folder's
 * connectors are closed too, before the shell hears `noticed`. A folder the
 * launcher named at start is never taken out. `undefined` without the shell.
 *
 * @param connectors - closes the connectors of a workspace, named by its real path
 */
export function shellChannelOf(
  keychain: HostKeychain | undefined,
  workspaceRoots: string[],
  profileFolder: string | undefined,
  log: (text: string) => void,
  connectors: { closeWorkspace(workspace: string): Promise<readonly string[]> },
): HostConnection | undefined {
  if (keychain === undefined) return undefined;
  // The real paths the shell's notices added, which are the only ones a close may take out.
  const opened = new Set<string>();
  const startRoots = realRootsOf(workspaceRoots);
  return new ShellChannel(
    keychain.channel,
    (folder) => {
      const result = openWorkspaceReporting(workspaceRoots, folder, profileFolder, log);
      if ("added" in result && !startRoots.has(result.added)) opened.add(result.added);
    },
    async (folder) => {
      const closed = closeOpenedWorkspace(workspaceRoots, opened, folder);
      if (closed === undefined) return;
      // The table reports each failure without the connector's secret values.
      const failures = await connectors.closeWorkspace(closed);
      for (const failure of failures) {
        log(`A connector of a folder Studio closed couldn't be closed: ${failure}\n`);
      }
    },
    profileFolder === undefined ? undefined : confirmerKeyRegistration(profileFolder, log),
  );
}

/**
 * The routes over files in the profile and the desktop engine's agent
 * messaging, whose risky answers wait on the profile's approval desk
 * (`agent-host.approval-desk-gate`), so the desk is made first.
 */
export function profileServices(
  profile: ProfileFolder | undefined,
  workspaceRoots: readonly string[],
  pairings: SecretStore | undefined,
): { messaging: HostMessaging; profileFiles: ReturnType<typeof profileFileRoutes> } {
  const profileFiles = profileFileRoutes(profile, workspaceRoots);
  const messaging = hostMessaging(
    profile,
    workspaceRoots,
    logToError,
    pairings,
    profileFiles.riskyAnswers,
  );
  return { messaging, profileFiles };
}

/**
 * The routes over files in the profile that every client reads through the
 * host: the integrations' request logs, the listed tool approvals and the
 * approval desk, the gate risky answers wait on, and the call that stops the
 * desk. None without a profile folder.
 */
export function profileFileRoutes(
  profile: ProfileFolder | undefined,
  workspaceRoots: readonly string[],
): Pick<HostApprovalRoutes, "routes" | "riskyAnswers" | "close"> {
  const approvals = hostApprovalRoutes(profile, logToError);
  return {
    routes: [
      ...requestLogRoutes(profile, workspaceRoots),
      ...hostToolApprovalRoutes(profile, workspaceRoots, logToError),
      ...approvals.routes,
    ],
    riskyAnswers: approvals.riskyAnswers,
    close: approvals.close,
  };
}
