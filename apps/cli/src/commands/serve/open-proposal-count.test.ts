import { verifies } from "@halonicjs/testing-spec";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runCli } from "../../run-cli.ts";
import { acmeProposalsSetup, proposeIn } from "../../test/acme-proposals.ts";
import { type AcmeRuns, makeAcmeRuns, removeAcmeRuns, writeFiles } from "../../test/acme-runs.ts";
import { captureIo } from "../../test/capture-io.ts";
import { proposalsCommandWith } from "../proposals/command.ts";
import { workspaceOpenProposalCount } from "./open-proposal-count.ts";

let acmeRuns: AcmeRuns;

beforeEach(async () => {
  acmeRuns = await makeAcmeRuns("open-proposal-count");
  await writeFiles(acmeRuns.acme, { "notes/today.md": "Two tickets.\n" });
});

afterEach(async () => {
  await removeAcmeRuns(acmeRuns);
});

verifies("inbox.proposals-elsewhere-open", () => {
  describe("the served workspace's open proposals", () => {
    it("counts none when no run left a proposal", async () => {
      expect(await workspaceOpenProposalCount(acmeRuns.acme, acmeRuns.profile)()).toBe(0);
    });

    it("counts only the open ones, not a rejected one", async () => {
      await proposeIn(acmeRuns, "run_mfx3k2a1_01jd8q", { "notes/today.md": "Three.\n" });
      await proposeIn(acmeRuns, "run_mfx3k2a1_7kq2mx", { "notes/plan.md": "Plan.\n" });
      const count = workspaceOpenProposalCount(acmeRuns.acme, acmeRuns.profile);
      expect(await count()).toBe(2);

      const command = proposalsCommandWith(acmeProposalsSetup(acmeRuns));
      await runCli(["proposals", "reject", "7kq2mx"], captureIo(acmeRuns.acme), [command]);
      expect(await count()).toBe(1);
    });
  });
});
