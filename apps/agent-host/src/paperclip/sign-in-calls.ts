/**
 * The Paperclip requests a sign-in may send, and nothing else. HAL-17423
 * found that a board key can make more board keys that never expire, so no
 * request here makes, lists or deletes keys. The Paperclip client's
 * `PaperclipSignInClient` sends them: start, poll and cancel through its own
 * sign-in list, `me` and the revoke through the messaging list (HAL-17439).
 */
export const signInRequests = {
  createChallenge: "POST /api/cli-auth/challenges",
  pollChallenge: "GET /api/cli-auth/challenges/{id}",
  cancelChallenge: "POST /api/cli-auth/challenges/{id}/cancel",
  readMe: "GET /api/cli-auth/me",
  revokeCurrent: "POST /api/cli-auth/revoke-current",
} as const;

/** What a sign-in asks Paperclip for when it starts a challenge. */
export interface ChallengeRequest {
  /** The text the approval page shows: the phrase Studio shows too. */
  command: string;
  /** The name Paperclip gives the key, followed by "(board)". */
  clientName: string;
  requestedAccess: "board";
  /** Only labels Paperclip's audit log; it doesn't limit the key. A new connection has none yet. */
  requestedCompanyId?: string;
}

/**
 * A challenge Paperclip made. It already holds the key, which works only
 * once the board approves.
 */
export interface CreatedChallenge {
  id: string;
  /** The challenge's own secret, sent with every poll and the cancel. */
  token: string;
  /** The board key. It must never leave the engine's memory before approval. */
  boardApiToken: string;
  /** The approval page's path on the connection's address, such as `/cli-auth/<id>?token=…`. */
  approvalPath: string;
}

/** A challenge's state, as Paperclip reports it on a poll. */
export type ChallengeStatus = "pending" | "approved" | "cancelled" | "expired";

/** Who a key belongs to, from `/api/cli-auth/me`. */
export interface KeyOwner {
  userId: string;
  /** The companies the user belongs to. */
  companyIds: readonly string[];
}

/**
 * The Paperclip calls a sign-in makes, one per entry in
 * {@link signInRequests}. Each throws on a failed call, with no key, header
 * or answer body in its error.
 */
export interface SignInCalls {
  /** Starts a challenge. */
  createChallenge(request: ChallengeRequest): Promise<CreatedChallenge>;
  /** Reads a challenge's state. */
  pollChallenge(challenge: ChallengeRef): Promise<ChallengeStatus>;
  /**
   * Cancels a challenge, so a late approval makes no working key, and answers
   * the state it ended in (Paperclip's `status`). `approved` means the board
   * approved it first: the key works, and the caller must revoke it.
   */
  cancelChallenge(challenge: ChallengeRef): Promise<ChallengeStatus>;
  /** Reads who the key belongs to. */
  readMe(key: string): Promise<KeyOwner>;
  /** Revokes the key it is sent with. */
  revokeCurrent(key: string): Promise<void>;
}

/** The challenge a poll or a cancel names: its ID and its own secret. */
export interface ChallengeRef {
  id: string;
  token: string;
}

/**
 * Where a signed-in key goes: the host keeps it in memory for the
 * connection, and the approved poll's answer hands it to Studio once, which
 * writes it to the OS keychain, one entry per connection (A3d).
 */
export interface PaperclipKeyStore {
  /**
   * Keeps the key with the address and company it was made for, marked as made by the sign-in
   * `signInId`, so a revoke that names that sign-in finds it; a failure makes the flow revoke it.
   */
  save(entry: StoredPaperclipKey, signInId: string): Promise<SavedKey>;
  /**
   * Undoes a save whose key never reached Studio's keychain: puts back the
   * key the connection held before, or else forgets the key and stops the
   * connection's provider, and removes the connection file the save wrote. A
   * file that was there before stays.
   */
  drop(entry: StoredPaperclipKey, saved: SavedKey): Promise<void>;
}

/** What a save did, so {@link PaperclipKeyStore.drop} undoes only that. */
export interface SavedKey {
  /** Whether the save wrote a new connection file. */
  createdFile: boolean;
  /**
   * Puts back the key the connection held before the save, when it held one:
   * {@link PaperclipKeyStore.drop} then leaves the connection signed in with
   * its old key instead of signed out.
   */
  putBack?: () => void;
}

/** A keychain entry: the key and the connection it was made for (`agent-host.paperclip-key`). */
export interface StoredPaperclipKey {
  /** The connection's address: scheme, host and port. */
  address: string;
  companyId: string;
  key: string;
  /** The workspace that holds the connection file. */
  workspace: string;
  /** The connection's name, its file name without `.yaml`. */
  name: string;
}
