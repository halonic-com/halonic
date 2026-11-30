import { randomUUID } from "node:crypto";
import { link, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { ConfirmerKeys } from "@halonicjs/ports";
import { decodeBase64url } from "@halonicjs/std";
import { writeFlushedFile } from "./flushed-write.ts";
import { isMissing } from "./links.ts";
import { makePrivateFolder, readUnlinkedFile } from "./private-files.ts";

/** The file name of the confirmer's key inside the folder. */
const keyFileName = "confirmer-key.json";

/** An Ed25519 public key is 32 bytes. */
const publicKeyLength = 32;

/** What {@link FileConfirmerKeys.register} did: kept the key (or already kept that same key), or found another one kept. */
export type ConfirmerKeyRegistration = "registered" | "taken";

/**
 * The one confirmer key a host trusts, as a JSON file in a private folder of
 * the user's profile. The first key registered wins and is never replaced:
 * registering it again is `registered`, and any other key, from anyone, is `taken`. Only the host's start-up
 * channel may call `register`, so an agent can never put in a key of its own
 * and sign its own answers. Signatures are checked with the Web Crypto API.
 * The folder must never be inside a workspace, and a key file that is a link
 * can't be read.
 */
export class FileConfirmerKeys implements ConfirmerKeys {
  readonly #root: string;

  /** @param root - the folder for the key, such as `<profile>/approvals`; created on the first registration */
  constructor(root: string) {
    this.#root = resolve(root);
  }

  /**
   * Keeps `publicKey`, a raw Ed25519 public key as base64url without padding,
   * unless a key is already kept. `registered` when it is now the kept key,
   * `taken` when another key is.
   *
   * @throws {RangeError} when `publicKey` isn't a raw Ed25519 public key.
   */
  async register(publicKey: string): Promise<ConfirmerKeyRegistration> {
    const bytes = decodeBase64url(publicKey);
    if (bytes === undefined || bytes.length !== publicKeyLength) {
      throw new RangeError("The confirmer key isn't a raw Ed25519 public key.");
    }
    await importKey(bytes);
    const file = this.#file();
    const temporary = `${file}.${randomUUID()}.tmp`;
    await makePrivateFolder(this.#root);
    try {
      await writeFlushedFile(temporary, `${JSON.stringify({ publicKey })}\n`, { mode: 0o600 });
      // A hard link fails when the key file is there, so of two registrations only one wins.
      await link(temporary, file);
      return "registered";
    } catch (error) {
      if (!isAlreadyThere(error)) throw error;
    } finally {
      await rm(temporary, { force: true });
    }
    // The shell offers its key on every start, so only a different key is `taken`:
    // the lost-key line in its log then means a real mismatch.
    return (await this.#keeps(bytes)) ? "registered" : "taken";
  }

  async verify(message: string, signature: string): Promise<boolean> {
    const signatureBytes = decodeBase64url(signature);
    if (signatureBytes === undefined) return false;
    const publicKey = await this.#publicKey();
    if (publicKey === undefined) return false;
    const key = await importKey(publicKey);
    return crypto.subtle.verify("Ed25519", key, signatureBytes, new TextEncoder().encode(message));
  }

  /** Whether the kept key is exactly `bytes`. */
  async #keeps(bytes: Uint8Array): Promise<boolean> {
    const kept = await this.#publicKey();
    return kept?.every((byte, index) => byte === bytes[index]) === true;
  }

  /** The kept key's bytes, `undefined` when none is kept. */
  async #publicKey(): Promise<Uint8Array<ArrayBuffer> | undefined> {
    const file = this.#file();
    let text: string;
    try {
      text = await readUnlinkedFile(file);
    } catch (error) {
      if (isMissing(error)) return undefined;
      throw unreadable(file, error);
    }
    const bytes = parseKey(text);
    if (bytes === undefined) throw unreadable(file, new Error("It isn't a confirmer key."));
    return bytes;
  }

  #file(): string {
    return join(this.#root, keyFileName);
  }
}

function importKey(bytes: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", bytes, { name: "Ed25519" }, false, ["verify"]);
}

/** Exactly `{ publicKey }` with 32 bytes, else `undefined`. */
function parseKey(text: string): Uint8Array<ArrayBuffer> | undefined {
  let record: unknown;
  try {
    record = JSON.parse(text);
  } catch {
    // Not JSON: the caller reports the file as unreadable.
    return undefined;
  }
  if (typeof record !== "object" || record === null || Array.isArray(record)) return undefined;
  if (Object.keys(record).join(",") !== "publicKey") return undefined;
  const publicKey: unknown = (record as { publicKey: unknown }).publicKey;
  if (typeof publicKey !== "string") return undefined;
  const bytes = decodeBase64url(publicKey);
  return bytes?.length === publicKeyLength ? bytes : undefined;
}

function isAlreadyThere(error: unknown): boolean {
  return error instanceof Error && (error as NodeJS.ErrnoException).code === "EEXIST";
}

function unreadable(file: string, cause: unknown): Error {
  return new Error(`The confirmer key can't be read (${JSON.stringify(file)}).`, { cause });
}
