import type { ProgramResult, WslDistro, WslHost, WslPolicy } from "./host.ts";
import { RUNTIME_UPDATER } from "./runtime.ts";

/** The SHA-256 the fake's image has, unless a test changes `machine.imageSha256`. */
export const FAKE_IMAGE_SHA256 = "c0".repeat(32);

/** A Windows machine as a test sets it up: what WSL says, and every call the setup made. */
export interface FakeWsl {
  host: WslHost;
  calls: string[];
  /** Registered distros; `wsl --import` adds one. */
  distros: WslDistro[];
  runOnce: string | null;
  machine: {
    build: number | null;
    bootedAt: string;
    policy: WslPolicy;
    installed: boolean;
    virtualisationOff: boolean;
    kernel: string;
    importCode: number;
    cancel: boolean;
    /** What `wsl --install` ends with once it ran; the machine then counts WSL as installed. */
    installCode: number;
    dockerSocket: boolean;
    wslFolder: string;
    distroStarts: boolean;
    /** The runtime version `/opt/halonic/current` points at, or `null`: the image ships none. */
    runtime: string | null;
    /** What the runtime updater's `install` ends with; 0 makes the version current. */
    runtimeInstallCode: number;
    /** The image version `status` reports; `""` is an image from before HAL-15161. */
    image: string;
    /** The image version a distro has after `wsl --import`. */
    importedImage: string;
    /** The runtime updater's `status` fails, so the image version can't be read. */
    statusFails: boolean;
    /** What `wsl --export` ends with. */
    exportCode: number;
    /** The size of the backup `wsl --export` leaves; `null` is no file. */
    exportedSize: number | null;
    /** A line `wsl.exe` prints before the updater's `status` JSON, such as a warning. */
    statusPreamble: string;
    /** What `wsl --unregister` ends with; anything but 0 keeps the distro. */
    unregisterCode: number;
    /** The SHA-256 of the bytes `wsl --import` reads, or `null` when it stops early. */
    imageSha256: string | null;
    /** `wsl --list` fails, so the setup sees no distros even when some are registered. */
    listFails: boolean;
  };
}

const ok = (output = ""): ProgramResult => ({ code: 0, output });

/** What the runtime updater's `status` prints in the fake distro. */
const runtimeStatus = (current: string | null, image: string): ProgramResult =>
  ok(`{"current":"${current ?? ""}","previous":"","securityUpdated":"","image":"${image}"}\n`);

/** The runtime updater's `status` in the fake distro, or a failure when the machine says so. */
const updaterStatus = (machine: FakeWsl["machine"]): ProgramResult =>
  machine.statusFails
    ? { code: 1, output: "" }
    : withPreamble(machine.statusPreamble, runtimeStatus(machine.runtime, machine.image));

const withPreamble = (preamble: string, result: ProgramResult): ProgramResult =>
  preamble === "" ? result : { ...result, output: `${preamble}\n${result.output}` };

export function fakeWsl(): FakeWsl {
  const fake: FakeWsl = {
    calls: [],
    distros: [],
    runOnce: null,
    machine: {
      build: 22631,
      bootedAt: "boot-1",
      policy: { allowWsl: undefined },
      installed: false,
      virtualisationOff: false,
      kernel: "6.6.87.2-1",
      importCode: 0,
      cancel: false,
      installCode: 3010,
      dockerSocket: false,
      wslFolder: "",
      distroStarts: true,
      runtime: null,
      runtimeInstallCode: 0,
      image: "3",
      importedImage: "3",
      statusFails: false,
      exportCode: 0,
      exportedSize: 1024,
      statusPreamble: "",
      unregisterCode: 0,
      imageSha256: FAKE_IMAGE_SHA256,
      listFails: false,
    },
    host: undefined as never,
  };
  const { machine } = fake;
  fake.host = {
    windowsBuild: async () => machine.build,
    bootedAt: async () => machine.bootedAt,
    policy: async () => machine.policy,
    status: async () => {
      fake.calls.push("wsl --status");
      if (!machine.installed)
        return { code: 1, output: "The Windows Subsystem for Linux is not installed." };
      if (machine.virtualisationOff)
        return {
          code: 1,
          output: "WSL2 is not supported: virtualization is disabled (0x80370102)",
        };
      return ok("Default Version: 2");
    },
    distros: async () => (machine.listFails ? [] : fake.distros),
    installWsl: async () => {
      fake.calls.push("wsl --install --no-distribution --web-download");
      if (machine.cancel) return { code: 1223, output: "", cancelled: true };
      if (machine.virtualisationOff)
        return { code: 1, output: "Error: 0x80370102", cancelled: false };
      if (machine.installCode === 0 || machine.installCode === 3010) machine.installed = true;
      return { code: machine.installCode, output: "", cancelled: false };
    },
    updateWsl: async () => {
      fake.calls.push("wsl --update");
      machine.kernel = "6.6.87.2-1";
      return { code: 0, output: "", cancelled: false };
    },
    importDistro: async (name, location, rootfs) => {
      fake.calls.push(`wsl --import ${name} ${location} ${rootfs} --version 2`);
      // As WSL does, a taken name is refused before the image is read.
      if (fake.distros.some((distro) => distro.name === name))
        return {
          code: 1,
          output: "A distribution with the supplied name already exists.",
          sha256: null,
        };
      const sha256 = machine.imageSha256;
      if (machine.importCode !== 0)
        return { code: machine.importCode, output: "import failed", sha256 };
      machine.image = machine.importedImage;
      fake.distros.push({
        name,
        state: "Stopped",
        version: 2,
        isDefault: fake.distros.length === 0,
      });
      return { ...ok(), sha256 };
    },
    exportDistro: async (name, file) => {
      fake.calls.push(`wsl --export ${name} ${file}`);
      return { code: machine.exportCode, output: machine.exportCode === 0 ? "" : "export failed" };
    },
    exportedSize: async () => machine.exportedSize,
    unregisterDistro: async (name) => {
      fake.calls.push(`wsl --unregister ${name}`);
      if (machine.unregisterCode !== 0) return { code: machine.unregisterCode, output: "in use" };
      fake.distros = fake.distros.filter((distro) => distro.name !== name);
      return ok();
    },
    runInDistro: async (_name, program) => {
      fake.calls.push(`in distro: ${program.join(" ")}`);
      if (!machine.distroStarts) return { code: 1, output: "cannot start" };
      if (program[0] === "true") return ok();
      if (program[0] === "uname") return ok(`${machine.kernel}\n`);
      if (program[0] === "test") return { code: machine.dockerSocket ? 0 : 1, output: "" };
      if (program[0] === "ls") return ok(machine.wslFolder);
      if (program[0] === RUNTIME_UPDATER) return updaterStatus(machine);
      return { code: 127, output: "" };
    },
    installRuntime: async (_name, runtime) => {
      fake.calls.push(`install runtime ${runtime.version} ${runtime.sha256} ${runtime.archive}`);
      if (machine.runtimeInstallCode === 0) machine.runtime = runtime.version;
      return { code: machine.runtimeInstallCode, output: "" };
    },
    setRunOnce: async (command) => {
      fake.calls.push("set RunOnce");
      fake.runOnce = command;
    },
    clearRunOnce: async () => {
      fake.calls.push("clear RunOnce");
      fake.runOnce = null;
    },
  };
  return fake;
}
