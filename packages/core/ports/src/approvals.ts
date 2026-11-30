/** Version of the {@link OpenApprovals} and {@link ConfirmerKeys} ports. A breaking change bumps it and comes with an ADR. */
export const approvalsVersion = 1;

/** What a host asks a person to approve; only these kinds go through the approval desk. */
export type ApprovalKind = "folder-trust" | "instruction-trust" | "risky-answer";

/** One approval that waits for a signed answer, as plain data any client can show. */
export interface OpenApproval {
  /** Never reused on its host, across restarts too: letters, digits, `_` and `-`, at most 64. */
  id: string;
  kind: ApprovalKind;
  /** What the person is asked, as the host words it from its own copy of the item. */
  question: string;
  /** The SHA-256, as 64 lowercase hex, of the item and the answer the approval is about. */
  digest: string;
  /** ISO time after which the approval ends as declined. */
  expiresAt: string;
}

/**
 * The approvals a host has open, kept outside memory so a restart finds and
 * declines them. A host has at most one open at a time.
 */
export interface OpenApprovals {
  /** Keeps `approval`, replacing one with the same id. */
  put(approval: OpenApproval): Promise<void>;
  /** The approval with `id`, if it is open. */
  get(id: string): Promise<OpenApproval | undefined>;
  /** Removes the approval with `id`; removing one that isn't open is not an error. */
  remove(id: string): Promise<void>;
  /** Every open approval, oldest first. */
  list(): Promise<OpenApproval[]>;
}

/**
 * The confirmers' public keys a host trusts to sign answers. Registering a
 * key is not part of the port: only the host's start-up channel adds one, so
 * nothing a client can call reaches it.
 */
export interface ConfirmerKeys {
  /**
   * Whether `signature` (base64url without padding) is a valid Ed25519 signature over the
   * UTF-8 `message` by any registered key. Never throws for a malformed
   * signature: that is `false`.
   */
  verify(message: string, signature: string): Promise<boolean>;
}
