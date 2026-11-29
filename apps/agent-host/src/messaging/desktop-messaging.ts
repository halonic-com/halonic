import { createHash } from "node:crypto";
import { join } from "node:path";
import { PaperclipSignInClient, paperclipSourceId } from "@halonicjs/adapter-paperclip-client";
import type { PaperclipKeyUse } from "@halonicjs/host-agent-messaging-hub";
import { namedWorkspace } from "../server/named-workspace.ts";
import { type JoinedEngine, joinedEngineOf, type ServerEngineOptions } from "./server-engine.ts";
import {
  type Disconnected,
  WorkspaceMessaging,
  type WorkspaceMessagingOptions,
} from "./workspace-messaging.ts";

/** What the desktop engine needs; each workspace gets its own messaging and cache folder. */
export interface DesktopMessagingOptions
  extends Omit<WorkspaceMessagingOptions, "workspace" | "cacheFolder" | "engine"> {
  /** The messaging cache's folder in the app data folder; each workspace gets a folder inside it. */
  cacheRoot: string;
  /** Each workspace's messaging engine setting and pairing; without them every workspace runs on this computer. */
  engines?: Pick<ServerEngineOptions, "setting" | "pairings" | "warn">;
}

/**
 * What a sign-in's revoke did (`agent-host.paperclip-sign-in-revoke`): `revoked` or `not-revoked`
 * by Paperclip, the key and the cache gone either way; or `key-changed`, when the key held isn't
 * that sign-in's, with nothing changed.
 */
export interface SignInRevoked {
  outcome: "revoked" | "not-revoked" | "key-changed";
}

/**
 * The desktop engine's messaging (ADR 2026-11-24, agent messaging, deployment
 * (a)): one {@link WorkspaceMessaging} for each workspace the launcher named,
 * made when Studio first asks for it. Keys are bound to their workspace, so
 * each workspace sees only the connections the person connected there.
 */
export class DesktopMessaging {
  readonly #options: DesktopMessagingOptions;
  readonly #workspaces = new Map<string, WorkspaceMessaging>();
  /** The workspace Studio last asked for, which a paired phone reads. */
  #lastAsked: string | undefined;

  constructor(options: DesktopMessagingOptions) {
    this.#options = options;
  }

  /**
   * The messaging of `folder`, or `undefined` when it isn't the real path of
   * a workspace the launcher named. It becomes the workspace a paired phone
   * reads ({@link lastAsked}).
   */
  async of(folder: string): Promise<WorkspaceMessaging | undefined> {
    const messaging = await this.#find(folder);
    if (messaging !== undefined) this.#lastAsked = messaging.workspace;
    return messaging;
  }

  /**
   * The messaging a paired phone reads (`agent-host.phone-workspace`): the
   * workspace Studio last asked for, or the first one the launcher named
   * before Studio asks; `undefined` when the launcher named none. Asking
   * here changes nothing: only Studio picks the workspace.
   */
  lastAsked(): Promise<WorkspaceMessaging | undefined> {
    const folder = this.#lastAsked ?? this.#options.workspaceRoots[0];
    return folder === undefined ? Promise.resolve(undefined) : this.#find(folder);
  }

  async #find(folder: string): Promise<WorkspaceMessaging | undefined> {
    const workspace = await namedWorkspace(this.#options.workspaceRoots, folder);
    if (workspace === undefined) return undefined;
    const known = this.#workspaces.get(workspace);
    if (known !== undefined) return known;
    const engine = await this.#engineOf(workspace);
    // Another call may have made it while the setting was read.
    const madeMeanwhile = this.#workspaces.get(workspace);
    if (madeMeanwhile !== undefined) return madeMeanwhile;
    const made = new WorkspaceMessaging({
      ...this.#options,
      workspace,
      cacheFolder: join(this.#options.cacheRoot, folderNameOf(workspace)),
      engine,
    });
    this.#workspaces.set(workspace, made);
    return made;
  }

  /**
   * Whether the workspace at `folder` runs its messaging on a server, so
   * Connect and Disconnect of local Paperclip are refused there
   * (`agent-host.messaging-engine`); `false` for a folder that isn't one.
   */
  async usesServer(folder: string): Promise<boolean> {
    return (await this.of(folder))?.engine.kind === "server";
  }

  /**
   * Reads the setting and pairing of the workspace at `folder` again and
   * joins what they say now, after the setting changed
   * (`agent-host.messaging-engine`).
   *
   * @returns whether `folder` is the real path of a workspace the launcher named
   */
  async switchEngine(folder: string): Promise<boolean> {
    const messaging = await this.of(folder);
    if (messaging === undefined) return false;
    await messaging.switchEngine(await this.#engineOf(messaging.workspace));
    return true;
  }

  /**
   * Joins "This computer" in the workspace at `folder` and deletes its
   * messaging cache, once its setting is gone
   * (`agent-host.server-engine-pairing`).
   */
  async leaveServer(folder: string): Promise<void> {
    await (await this.of(folder))?.leaveServer();
  }

  /**
   * Disconnect (`agent-host.paperclip-key`) in the workspace at `folder`, then
   * in every other open workspace that holds the same key for a connection of
   * the same name: Studio deletes the one keychain entry for that name, and
   * when the revoke failed the key stays valid, so no workspace may go on
   * polling with it.
   *
   * @returns what Disconnect did, or `undefined` when `folder` isn't the real path of a workspace the launcher named
   */
  async disconnect(folder: string, connection: string): Promise<Disconnected | undefined> {
    const messaging = await this.of(folder);
    if (messaging === undefined) return undefined;
    const madeFor = this.#options.keys.madeFor({ workspace: messaging.workspace, connection });
    const disconnected = await messaging.disconnect(connection);
    if (madeFor === undefined) return disconnected;
    const others = [...this.#workspaces.values()].filter((other) => other !== messaging);
    await Promise.all(others.map((other) => other.forgetSameKey(connection, madeFor)));
    return disconnected;
  }

  /**
   * Revokes the key held for `connection` in the workspace at `folder` only when the sign-in
   * `signInId` made it (`agent-host.paperclip-sign-in-revoke`). The key leaves memory in the same
   * step as the check, here and in every other workspace that holds the same key, before any wait;
   * so a sign-in that stores a key while Paperclip is asked keeps its key, and Paperclip gets only
   * this sign-in's key. Any other key, or none, is `key-changed` with nothing changed or sent.
   *
   * @returns what the revoke did, or `undefined` when `folder` isn't the real path of a workspace the launcher named
   */
  async revokeSignIn(
    folder: string,
    connection: string,
    signInId: string,
  ): Promise<SignInRevoked | undefined> {
    const messaging = await this.of(folder);
    if (messaging === undefined) return undefined;
    const binding = { workspace: messaging.workspace, connection };
    const withdrawn = this.#options.keys.withdraw(binding, signInId);
    if (withdrawn === undefined) return { outcome: "key-changed" };
    const others = [...this.#workspaces.values()].filter((other) => other !== messaging);
    // Started before the revoke's wait: each forgets its key at once, and only its cache waits.
    const dropped = Promise.all([
      messaging.drop(connection),
      ...others.map((other) => other.forgetSameKey(connection, withdrawn.madeFor)),
    ]);
    const revoking = withdrawn
      .send((use) => this.#revokeKey(use))
      .then(
        () => true,
        (error: unknown) => {
          this.#options.report({
            provider: paperclipSourceId(connection),
            action: "revoke",
            error,
          });
          return false;
        },
      );
    // Awaited together, so a drop that fails while Paperclip is asked is handled at once and
    // fails the revoke, instead of being a rejection nobody handles, which ends the host.
    const [revoked] = await Promise.all([revoking, dropped]);
    return { outcome: revoked ? "revoked" : "not-revoked" };
  }

  /** Asks Paperclip to revoke `use.key` at the origin it was made for, as the sign-in's own revoke does. */
  #revokeKey(use: PaperclipKeyUse): Promise<void> {
    const { fetch } = this.#options;
    const client = new PaperclipSignInClient({
      address: use.origin,
      ...(fetch === undefined ? {} : { fetch }),
    });
    return client.revokeCurrent(use.key);
  }

  /** Reads every workspace's connected sources again; the poller calls it. Failures are reported, never thrown. */
  async refresh(): Promise<void> {
    await Promise.all([...this.#workspaces.values()].map((workspace) => workspace.refresh()));
  }

  /**
   * Tells each workspace which connections' live events touched their local copy, so Studio hears
   * of it before the read the events bring ends (`agent-host.paperclip-event-notice`).
   */
  heardEvents(ids: readonly string[]): void {
    for (const workspace of this.#workspaces.values()) workspace.heardEvents(ids);
  }

  /** The workspace's engine as its setting says; "This computer" without a setting. */
  #engineOf(workspace: string): Promise<JoinedEngine> {
    const { engines, fetch, now } = this.#options;
    if (engines === undefined) return Promise.resolve({ kind: "this-computer" });
    return joinedEngineOf(workspace, {
      ...engines,
      ...(fetch === undefined ? {} : { fetch }),
      ...(now === undefined ? {} : { now }),
    });
  }

  /** Stops following every workspace's changes, when the host stops. */
  close(): void {
    for (const workspace of this.#workspaces.values()) workspace.close();
  }
}

/** A workspace's cache folder name: a hash of its path, so no path can name another folder. */
function folderNameOf(workspace: string): string {
  return createHash("sha256").update(workspace).digest("hex").slice(0, 32);
}
