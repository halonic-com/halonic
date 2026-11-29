import {
  AgentHostPaperclipKey,
  AgentHostPaperclipSignIn,
  AgentHostServerEngine,
  type AgentHostTransport,
} from "@halonicjs/adapter-agent-host-client";
import type { ServiceRegistry } from "@halonicjs/app";
import {
  AgentConnectionsService,
  HostAgentConnections,
  HostServiceSignIn,
  hostServerEngine,
  type RestoreTrust,
  restoreWhenMayStart,
  ServerEngineService,
  serviceSignInKey,
  type TauriAgentHostTransport,
} from "@halonicjs/studio-services";

/**
 * Provides the desktop engine's connections for the open workspace, so
 * Settings › Connections shows and the Connect dialog signs in through the
 * agent host (ADR 2026-11-24, agent messaging, "Sign-in"). The Studio shell
 * keeps the approved key in the keychain; this page never sees it
 * (HAL-20278). Once the workspace may start something (the person trusted
 * it, or it reaches only the test model), it asks the shell to give the host
 * back the keys they signed in with in it, quietly, so a restart doesn't ask
 * them to sign in again (`services.paperclip-restore`); a folder that needs
 * trust and has none starts nothing. It also provides
 * the workspace's server engine, for the Messaging engine row
 * (`services.server-engine`), and the Inbox stepper's Paperclip sign-in over
 * the same connections, which asks the shell whether it keeps a key before
 * it starts (`services.service-sign-in`).
 * Without an agent host nothing is provided, and Settings shows no
 * Connections section.
 *
 * @param location - the workspace's real path, which the host binds keys to
 */
export function provideAgentConnections(
  services: ServiceRegistry,
  transport:
    | (AgentHostTransport &
        Pick<TauriAgentHostTransport, "restorePaperclipKeys" | "paperclipKeyKept">)
    | undefined,
  location: string,
  trust: RestoreTrust,
): void {
  if (transport === undefined) return;
  const signIn = new AgentHostPaperclipSignIn(transport, location);
  const report = (error: unknown) => console.error("Paperclip sign-in", error);
  const connections = new HostAgentConnections({
    signIn,
    host: new AgentHostPaperclipKey(transport),
    restoreKeys: (workspace) => transport.restorePaperclipKeys(workspace),
    workspace: location,
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: Date.now,
    report,
  });
  services.provide(AgentConnectionsService, connections);
  const serviceSignIn = new HostServiceSignIn({
    listed: () => signIn.listed(),
    connections,
    keyKept: (connection) => transport.paperclipKeyKept(location, connection),
    now: Date.now,
    report,
  });
  services.provide(serviceSignInKey, serviceSignIn);
  services.provide(
    ServerEngineService,
    hostServerEngine(new AgentHostServerEngine(transport, location)),
  );
  // Not awaited: the workspace opens at once, and a row shows Sign in again until its key is back.
  restoreWhenMayStart(
    trust,
    () => connections.restore(),
    () => connections.restoreHeldBack(),
  );
}
