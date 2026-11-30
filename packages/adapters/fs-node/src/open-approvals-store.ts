import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { OpenApproval, OpenApprovals } from "@halonicjs/ports";
import { writeFlushedFile } from "./flushed-write.ts";
import { isMissing } from "./links.ts";
import { makePrivateFolder, readUnlinkedFile } from "./private-files.ts";
import { renameOver } from "./rename-over.ts";

/** The file name of the open approvals inside the folder. */
const approvalsFileName = "open-approvals.json";

const approvalFields = ["digest", "expiresAt", "id", "kind", "question"];
const kinds = new Set(["folder-trust", "instruction-trust", "risky-answer"]);
const idPattern = /^[A-Za-z0-9_-]{1,64}$/;
const digestPattern = /^[0-9a-f]{64}$/;

/**
 * The host's open approvals as one JSON file in a private folder of the
 * user's profile, so a restart finds and declines them. A host has at most
 * one open at a time, so one small file holds them all. Every change writes
 * a temporary file and renames it over the list, one change at a time, so a
 * reader sees the old list or the new one. The folder must never be inside a
 * workspace: an agent that edits the workspace must not be able to add or
 * change what a person is asked. A list that is a link can't be read.
 */
export class FileOpenApprovals implements OpenApprovals {
  readonly #root: string;
  /** The last change, so the next one reads what it wrote. */
  #changes: Promise<void> = Promise.resolve();

  /** @param root - the folder for the list, such as `<profile>/approvals`; created on the first change */
  constructor(root: string) {
    this.#root = resolve(root);
  }

  put(approval: OpenApproval): Promise<void> {
    if (!isOpenApproval(approval)) {
      return Promise.reject(new RangeError("The approval isn't a valid open approval."));
    }
    const record = pickFields(approval);
    return this.#change((approvals) => [
      ...approvals.filter((open) => open.id !== record.id),
      record,
    ]);
  }

  async get(id: string): Promise<OpenApproval | undefined> {
    return (await this.list()).find((approval) => approval.id === id);
  }

  remove(id: string): Promise<void> {
    return this.#change((approvals) => approvals.filter((approval) => approval.id !== id));
  }

  async list(): Promise<OpenApproval[]> {
    await this.#changes.catch(() => undefined);
    return this.#read();
  }

  /** Runs `edit` after every earlier change, and writes its list unless nothing changed. */
  #change(edit: (approvals: OpenApproval[]) => OpenApproval[]): Promise<void> {
    const next = this.#changes
      .catch(() => undefined)
      .then(async () => {
        const before = await this.#read();
        const after = edit(before);
        if (JSON.stringify(after) === JSON.stringify(before)) return;
        await this.#write(after);
      });
    this.#changes = next;
    return next;
  }

  async #read(): Promise<OpenApproval[]> {
    const file = this.#file();
    let text: string;
    try {
      text = await readUnlinkedFile(file);
    } catch (error) {
      if (isMissing(error)) return [];
      throw unreadable(file, error);
    }
    return parseApprovals(file, text);
  }

  async #write(approvals: OpenApproval[]): Promise<void> {
    const file = this.#file();
    const temporary = `${file}.${randomUUID()}.tmp`;
    await makePrivateFolder(this.#root);
    try {
      await writeFlushedFile(temporary, `${JSON.stringify(approvals, null, 2)}\n`, {
        mode: 0o600,
      });
      await renameOver(temporary, file);
    } catch (error) {
      await rm(temporary, { force: true });
      throw error;
    }
  }

  #file(): string {
    return join(this.#root, approvalsFileName);
  }
}

/** Only an approval's own fields, in a fixed order. */
function pickFields(approval: OpenApproval): OpenApproval {
  const { id, kind, question, digest, expiresAt } = approval;
  return { id, kind, question, digest, expiresAt };
}

/** Exactly an approval's five fields, each in its format: a hand edit could add fields a client shows. */
function isOpenApproval(value: unknown): value is OpenApproval {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  if (Object.keys(value).sort().join(",") !== approvalFields.join(",")) return false;
  const fields = value as Record<string, unknown>;
  return (
    typeof fields["id"] === "string" &&
    idPattern.test(fields["id"]) &&
    typeof fields["kind"] === "string" &&
    kinds.has(fields["kind"]) &&
    typeof fields["question"] === "string" &&
    typeof fields["digest"] === "string" &&
    digestPattern.test(fields["digest"]) &&
    typeof fields["expiresAt"] === "string" &&
    !Number.isNaN(Date.parse(fields["expiresAt"]))
  );
}

function parseApprovals(file: string, text: string): OpenApproval[] {
  let approvals: unknown;
  try {
    approvals = JSON.parse(text);
  } catch (error) {
    throw unreadable(file, error);
  }
  if (!Array.isArray(approvals) || !approvals.every(isOpenApproval)) {
    throw unreadable(file, new Error("It isn't a list of open approvals."));
  }
  return approvals;
}

function unreadable(file: string, cause: unknown): Error {
  return new Error(`The open approvals can't be read (${JSON.stringify(file)}).`, { cause });
}
