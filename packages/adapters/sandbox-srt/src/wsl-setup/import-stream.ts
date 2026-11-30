// The image's import (HAL-20593): the image is read from one open handle,
// hashed as it is read, unpacked and streamed into `wsl --import … -`, so the
// bytes the setup checks against the pin are the bytes WSL imports, even if
// the file on disk is swapped while it runs.
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import { type Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";
import type { ImportResult, ProgramResult } from "./host.ts";

/** Runs a program with `input` as its standard input; never throws: `code` is `null` when it didn't start. */
export type RunWithInput = (
  file: string,
  args: string[],
  input: Readable,
) => Promise<ProgramResult>;

/** The image as it is read from its file: the unpacked stream, and its hash once read to the end. */
export interface ImageStream {
  /** The unpacked tar, for `wsl --import`'s standard input. */
  tar: Readable;
  /** Settles once reading ends: the SHA-256 of every byte read, or `null` when reading stopped early. */
  sha256: Promise<string | null>;
}

/**
 * Opens `rootfs` once and answers its unpacked stream. Each chunk is hashed as it passes, before
 * it is unpacked, so the hash covers exactly what was handed on. A read or unpack error ends the
 * stream, so the program reading it sees its input end and stops.
 */
export function readImage(rootfs: string): ImageStream {
  const hash = createHash("sha256");
  const hashing = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      hash.update(chunk);
      done(null, chunk);
    },
  });
  const tar = createGunzip();
  const sha256 = pipeline(createReadStream(rootfs), hashing, tar).then(
    () => hash.digest("hex"),
    () => null,
  );
  return { tar, sha256 };
}

/**
 * `wsl --import <name> <location> - --version 2` with the image from {@link readImage} as its
 * input, and the image's hash. WSL reads a plain tar from standard input; the image is unpacked
 * on the way so its format never depends on what WSL unpacks itself.
 *
 * `location` and its parent folders are made first: WSL makes only the last folder, and ends
 * with "The system cannot find the path specified" when a parent is missing (HAL-22188). When
 * they can't be made, WSL isn't started and `code` is `null`.
 */
export async function importFromStream(
  run: RunWithInput,
  wsl: string,
  name: string,
  location: string,
  rootfs: string,
): Promise<ImportResult> {
  try {
    await mkdir(location, { recursive: true });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { code: null, output: `couldn't make the distro's folder: ${reason}`, sha256: null };
  }
  const image = readImage(rootfs);
  const ended = await run(wsl, ["--import", name, location, "-", "--version", "2"], image.tar);
  // WSL may stop reading early; the stream is then ended so the hash settles as `null`.
  image.tar.destroy();
  return { ...ended, sha256: await image.sha256 };
}
