import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { grantPath } from "../src/grant-path.ts";
import { type MxcSdk, mxcSdkLoader } from "../src/machine.ts";
import { spawnOptions } from "../src/mxc-process.ts";
import { mxcSdkSetup } from "../src/sdk-setup.ts";

/** The Windows folder, for a host that doesn't say. */
const defaultSystemRoot = "C:\\Windows"; // leak-guard: allow absolute-path Windows' own folder

/** The failure the faulty runners give: no security environment, "drive not found". */
function isMachineFault(reason: string): boolean {
  return /CreateProcessSecurityEnvironment|0x8007000F/i.test(reason);
}

/**
 * Whether this runner can make a BaseContainer environment at all, asked of
 * the SDK alone, without the adapter's fence proof (HAL-22818). Some hosted
 * `windows-11-arm` machines fail every session before any program starts
 * (`CreateProcessSecurityEnvironment failed`, HRESULT 0x8007000F). The CI job
 * runs this file first, so such a machine fails with a message that names it a
 * machine fault; any other failure keeps its own message. It still fails: a
 * run that proved nothing must not pass.
 */
describe("this runner's MXC", () => {
  let folder: string;
  let sdk: MxcSdk;

  beforeAll(async () => {
    const local = process.env["LOCALAPPDATA"] ?? join(homedir(), "AppData", "Local");
    const root = join(local, "halonic-fence-tests");
    await mkdir(root, { recursive: true });
    folder = await mkdtemp(join(root, "machine-"));
    const setup = mxcSdkSetup({ root: join(folder, "mxc-sdk") });
    const download = await setup.download();
    if (!download.done) throw new Error(`MXC's SDK didn't download: ${download.problem}`);
    sdk = await mxcSdkLoader(process.platform, setup.importSdk)();
  });

  afterAll(async () => {
    // The SDK's native module stays loaded, so Windows may keep a file: the runner cleans it.
    if (folder) await rm(folder, { recursive: true, force: true }).catch(() => undefined);
  });

  it("starts Node in a BaseContainer box", async () => {
    console.log("MXC platform support:", JSON.stringify(sdk.getPlatformSupport()));
    console.log("MXC backends:", JSON.stringify(sdk.getAvailableBackends()));
    const work = join(folder, "work");
    await mkdir(work);
    const started = await sdk
      .spawn(
        {
          command: `"${process.execPath}" -e 0`,
          workingDirectory: grantPath(work),
          filesystem: {
            readonlyPaths: [grantPath(dirname(process.execPath))],
            readwritePaths: [grantPath(work)],
            deniedPaths: [],
          },
          network: {
            egress: { default: "deny" },
            ingress: { default: "deny", hostLoopback: "deny" },
          },
          ui: { disable: false, clipboard: "none", allowInputInjection: false },
          // MXC refuses a box without these two, as the adapter's `boxEnvironment` knows.
          environment: {
            SYSTEMROOT: process.env["SystemRoot"] ?? defaultSystemRoot,
            LOCALAPPDATA: work,
          },
          inheritDefaultEnvironment: false,
          timeoutMs: 60_000,
        },
        spawnOptions,
      )
      .catch((error: unknown) => {
        const reason = error instanceof Error ? error.message : String(error);
        // Only the known machine fault gets that name; any other refusal is ours to fix.
        if (!isMachineFault(reason)) throw error;
        throw new Error(
          `Machine fault, not a fence result: MXC can't make a BaseContainer environment on this runner (${reason}). Rerun the job; see HAL-22818.`,
        );
      });
    const ended = await started.wait();
    started.dispose();
    expect(ended).toMatchObject({ exitCode: 0, timedOut: false });
  });
});
