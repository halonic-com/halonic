import type { AgentHostAnswer, AgentHostTransport } from "@halonicjs/adapter-agent-host-client";
import type { TauriFileShell } from "@halonicjs/adapter-fs-tauri";
import { MemorySecrets, MemoryTokenStore } from "@halonicjs/adapter-memory";
import { ServiceRegistry } from "@halonicjs/app";
import {
  ConnectorStatusHostService,
  ListedToolsHostService,
  RefusalsFeed,
} from "@halonicjs/studio-feature-library/api";
import { secretsKey, tokenStoreKey } from "@halonicjs/studio-services";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it, vi } from "vitest";
import type { WorkspaceTrust } from "../studio/workspace-trust.ts";
import { provideLibraryServices } from "./provide-library-services.ts";

const location = "memory:acme";

/** Acme's agent host, which keeps `read_note` of `notes` as waiting, and the bodies it was sent. */
function acmeHost() {
  const asked: { route: string; body: Record<string, unknown> }[] = [];
  const transport = {
    request: async (route: string, body: Record<string, unknown>): Promise<AgentHostAnswer> => {
      asked.push({ route, body });
      if (route !== "POST /v1/tool-approvals/waiting") {
        throw new Error(`This test's host doesn't serve ${route}.`);
      }
      const version = {
        fingerprint: `htl1:${"a".repeat(64)}`,
        firstSeenAt: "2026-11-30T09:00:00.000Z",
      };
      return { status: 200, body: { tools: [{ name: "read_note", versions: [version] }] } };
    },
  } as unknown as AgentHostTransport;
  return { transport, asked };
}

/**
 * The Library's services for an Acme folder, with a shell that serves no files and runs the agent
 * host beside it, so the host's path of the folder is the folder's own location.
 */
function provideAcme(transport: AgentHostTransport) {
  const services = new ServiceRegistry();
  services.provide(secretsKey, new MemorySecrets());
  services.provide(tokenStoreKey, new MemoryTokenStore());
  const shell = {
    invoke: (command: string) =>
      command === "agent_host_workspace_location"
        ? Promise.resolve(null)
        : Promise.reject(new Error("This test's shell serves no files.")),
    openChannel: () => ({ argument: "__CHANNEL__:1", close: () => {} }),
  } as unknown as TauriFileShell;
  provideLibraryServices(services, {
    ipc: shell,
    files: shell,
    transport,
    trust: {} as WorkspaceTrust,
    askTrust: async () => "declined",
    location,
    refusals: new RefusalsFeed(),
    google: { list: async () => [], subscribe: () => () => {} },
    onFocus: () => () => {},
  });
  return services;
}

afterEach(() => {
  vi.restoreAllMocks();
});

verifies("studio.library-host-waiting", () => {
  it("lists the tools the agent host keeps as waiting for the open folder", async () => {
    const host = acmeHost();
    const status = provideAcme(host.transport).get(ConnectorStatusHostService);

    expect(await status.waiting("notes")).toEqual([{ source: "notes", name: "read_note" }]);
    expect(host.asked).toEqual([
      { route: "POST /v1/tool-approvals/waiting", body: { location, source: "notes" } },
    ]);
  });

  it("tells the status's listeners when the review it provides changes an approval", () => {
    // The files can't be watched in this test; the status reports that and goes on.
    vi.spyOn(console, "error").mockImplementation(() => {});
    const services = provideAcme(acmeHost().transport);
    const review = services.get(ListedToolsHostService);
    const subscribe = vi.spyOn(review, "subscribe");
    const listener = vi.fn();

    const stop = services.get(ConnectorStatusHostService).subscribe(listener);
    const tell = subscribe.mock.calls[0]?.[0];
    tell?.();

    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
  });
});
