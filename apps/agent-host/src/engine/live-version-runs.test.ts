import { startsOnRunVersion } from "@halonicjs/adapter-workspace-engine-node";
import type { RunVersion } from "@halonicjs/events";
import type { RunExecutor, StartRunRequest } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";

/** An executor that records the starts it is given; nothing else is called in these tests. */
function recordingExecutor(): { executor: RunExecutor; starts: StartRunRequest[] } {
  const starts: StartRunRequest[] = [];
  const executor = {
    id: "acme",
    start: async (request: StartRunRequest) => {
      starts.push(request);
      return { id: `run-${starts.length}` };
    },
  } as unknown as RunExecutor;
  return { executor, starts };
}

const nothingLive = { message: "Nothing is live yet, so there is nothing to run." };

const request: StartRunRequest = { hubId: "lab", workflowId: "change", input: {} };

verifies("agent-host.engine-run-version", () => {
  it("starts each run on the version current at its start, not the one from engine start", async () => {
    const { executor, starts } = recordingExecutor();
    const atOpen: RunVersion = {
      reads: "live-version",
      commit: "aaa111",
      versionDate: "2026-11-29",
    };
    const afterSave: RunVersion = {
      reads: "live-version",
      commit: "bbb222",
      versionDate: "2026-11-30",
    };
    let current = atOpen;
    const runs = startsOnRunVersion(executor, async () => current, nothingLive);

    await runs.start(request);
    current = afterSave;
    await runs.start(request);

    expect(starts).toEqual([
      { ...request, version: atOpen },
      { ...request, version: afterSave },
    ]);
  });

  it("leaves a start that names a version as it is", async () => {
    const { executor, starts } = recordingExecutor();
    const named: StartRunRequest = { ...request, version: { reads: "saved-files" } };

    await startsOnRunVersion(
      executor,
      async () => {
        throw new Error("The current version must not be read.");
      },
      nothingLive,
    ).start(named);

    expect(starts).toEqual([named]);
  });

  it("starts nothing when no version is live", async () => {
    const { executor, starts } = recordingExecutor();

    await expect(
      startsOnRunVersion(executor, async () => null, nothingLive).start(request),
    ).rejects.toMatchObject({
      kind: "conflict",
      message: "Nothing is live yet, so there is nothing to run.",
    });
    expect(starts).toEqual([]);
  });
});
