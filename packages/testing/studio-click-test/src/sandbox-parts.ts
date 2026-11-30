import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";

/**
 * A sandbox part as the WSL setup finds it (`apps/studio/src-tauri/crates/agent-host/src/parts.rs`):
 * the part beside the app first, then a copy kept in the profile's `parts` folder, else a download
 * from where its pin says.
 */
export interface SandboxPart {
  /** The part's name, such as `halonic-wsl`. */
  readonly name: string;
  /** Its size in bytes and where it downloads from, as its pin beside the app says; undefined without one. */
  readonly pin: { readonly size: number; readonly url: string } | undefined;
  /** Whether the part itself is beside the app, which the setup takes instead of a download. */
  readonly beside: boolean;
  /** Whether a copy is kept in the profile's `parts` folder, which the setup takes too. */
  readonly kept: boolean;
}

/** The parts the WSL setup can download, image first. */
const partNames = ["halonic-wsl", "halonic-runtime"] as const;

/**
 * Reads each part's pin and file beside the app in `appFolder`, and its kept copy,
 * `<name>-<sha256>.tar.gz`, in `partsFolder`. A missing pin, part or folder is no error.
 */
export async function readSandboxParts(
  appFolder: string,
  partsFolder: string,
): Promise<SandboxPart[]> {
  const kept = await orWhenMissing(readdir(partsFolder), []);
  return Promise.all(
    partNames.map(async (name) => ({
      name,
      pin: await readPin(join(appFolder, `${name}.json`)),
      beside: await orWhenMissing(
        stat(join(appFolder, `${name}.tar.gz`)).then(() => true),
        false,
      ),
      kept: kept.some((file) => file.startsWith(`${name}-`) && file.endsWith(".tar.gz")),
    })),
  );
}

async function readPin(file: string): Promise<SandboxPart["pin"]> {
  const text = await orWhenMissing(readFile(file, "utf8"), undefined);
  if (text === undefined) return undefined;
  const pin: unknown = JSON.parse(text);
  if (typeof pin !== "object" || pin === null) throw new Error(`${file} isn't a part pin`);
  const { size, url } = pin as Record<string, unknown>;
  if (typeof size !== "number" || typeof url !== "string")
    throw new Error(`${file} has no size and url`);
  return { size, url };
}

/** What `read` gives, or `fallback` when the file or folder isn't there; other errors throw. */
async function orWhenMissing<T, F>(read: Promise<T>, fallback: F): Promise<T | F> {
  try {
    return await read;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return fallback;
    throw error;
  }
}
