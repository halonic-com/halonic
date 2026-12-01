import type { SrtSandbox } from "@halonicjs/adapter-sandbox-srt";
import { hostApprovalRoutes } from "./approvals/host-approvals.ts";
import { workspaceRootsOf } from "./connector-places.ts";
import type { HostIo } from "./host.ts";
import { argumentAfter, logToError, shellChannelOf } from "./host-parts.ts";
import { hostMessaging } from "./messaging/host-messaging.ts";
import { optionalProfileOf } from "./profile-folder.ts";
import { hostSandboxChoice } from "./sandbox/choice-host.ts";
import { type SandboxChoiceSource, sandboxChoiceReadRoute } from "./sandbox/choice-routes.ts";
import { sweepRoots } from "./sandbox/sweep-lock.ts";
import { hostKeychainOf } from "./secrets/host-keychain.ts";
import { healthRoute } from "./server/health-route.ts";
import type { HostRoute } from "./server/host-server.ts";
import { serveHost } from "./serving-modes.ts";

/** The argument that starts the host in messaging-only mode. */
export const messagingOnlyArgument = "--messaging-only";

/** The paths a messaging-only host serves besides `/v1/health` and `GET /v1/sandbox/choice`. */
export const messagingOnlyPrefixes = ["/v1/messaging/", "/v1/paperclip/"] as const;

/**
 * The host in messaging-only mode (`--messaging-only`, requirement
 * `agent-host.messaging-only`): agent messaging and Paperclip's sign-in,
 * for Studio's shell to run beside itself on Windows while the harnesses
 * run in Halonic's WSL distro. It serves `GET /v1/health` and the routes
 * under {@link messagingOnlyPrefixes}, and nothing else: no run, harness,
 * sandbox, bridge, connector, model, plugin, file or remote route, so a
 * caller holding this host's token can't start an agent outside the
 * sandbox. Every other path answers 404, as an unknown one does.
 *
 * With a profile folder it also answers `GET /v1/sandbox/choice` for native
 * srt alone (HAL-21778): Studio puts that answer together with the distro
 * host's, so Sandbox for Windows can be picked while the distro's host is
 * down. It only reads: its trust check opens srt's canary session and
 * nothing else, and it never chooses again after a save.
 *
 * It also serves its approval desk's `/v1/approvals/` routes: its risky
 * inbox answers wait on that desk, and Studio's shell answers them there.
 *
 * The workspaces are the `--sweep-root`s, as for the full host, but none is
 * swept: this host takes no profile lock and opens no agent's sandbox. With
 * `--keychain-relay`, the shell names the folders opened later on its
 * channel (requirement `agent-host.opened-workspaces`).
 *
 * @param makeSandbox - makes native srt for the choice's checks, with no sweep roots
 * @returns the exit code, as the full host's
 */
export async function serveMessagingOnly(
  args: readonly string[],
  version: string,
  io: HostIo,
  makeSandbox: () => SrtSandbox,
): Promise<number> {
  const given = sweepRoots(args);
  if ("error" in given) {
    io.writeError(given.error);
    return 2;
  }
  const profileFolder = argumentAfter(args, "--profile-folder");
  const workspaceRoots = workspaceRootsOf(given.roots, profileFolder);
  const profile = optionalProfileOf(profileFolder);
  const log = (text: string) => io.writeError(text);
  const keychain = hostKeychainOf(args, profile, log);
  // This host opens no connectors, so a closed folder has none to close.
  const channel = shellChannelOf(keychain, workspaceRoots, profileFolder, log, {
    closeWorkspace: async () => [],
  });
  // Risky answers wait on this host's own approval desk, which Studio's shell answers.
  const approvals = hostApprovalRoutes(profile, logToError);
  const messaging = hostMessaging(
    profile,
    workspaceRoots,
    logToError,
    keychain?.pairings,
    approvals.riskyAnswers,
  );
  const choice =
    profileFolder === undefined
      ? undefined
      : hostSandboxChoice({ id: "srt", sandbox: makeSandbox() }, profileFolder);
  const host = {
    routes: messagingOnlyRoutes(version, messaging.routes, choice, approvals.routes),
    stop: async () => {
      await messaging.stop();
      await approvals.close();
    },
    listeningOn: () => {},
  };
  return await serveHost(args, io, host, channel);
}

/**
 * `/v1/health`, the routes of `messaging` under {@link messagingOnlyPrefixes},
 * `GET /v1/sandbox/choice` when there is a `choice`, and the approval desk's
 * `approvals` routes, which its risky answers wait on: a route added to the
 * messaging later under another path is left out, rather than served by this
 * host unnoticed, and so is choosing again after a save.
 */
export function messagingOnlyRoutes(
  version: string,
  messaging: readonly HostRoute[],
  choice?: Pick<SandboxChoiceSource, "current" | "start">,
  approvals: readonly HostRoute[] = [],
): HostRoute[] {
  const served = messaging.filter((route) =>
    messagingOnlyPrefixes.some((prefix) => route.path.startsWith(prefix)),
  );
  const choiceRoutes = choice === undefined ? [] : [sandboxChoiceReadRoute(choice)];
  return [healthRoute(version), ...served, ...choiceRoutes, ...approvals];
}
