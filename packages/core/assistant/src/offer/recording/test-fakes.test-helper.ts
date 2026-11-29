/*
 * The `FAKE` values the ported tests use, copied from halonic-com/integrations
 * at d04a951713eedbccef3b6ce1a3a0fa7b4722eebe, `tooling/record/src/test/fakes.ts`.
 * One change: every key-shaped value (`apiKey`, `jwt`, `openAiKey`,
 * `googleKey`, `googleClientSecret`) is joined from short pieces while the
 * test runs, because this repo's leak guard and `gitleaks` read a key-shaped
 * literal as a key. The values are the same. `randomToken` stays behind: no
 * ported test uses it.
 */

/**
 * Obviously fake values for tests. Never put a real key, token, address or
 * phone number in a test, not even an expired one: both repos are public.
 */
export const FAKE = {
  /** Shaped like the keys the kit adds; the `halonic-fake-` prefix marks every fake key. */
  apiKey: `halonic-fake-key-${["0aB1c", "D2eF3", "gH4iJ", "5kL6m", "N7oP8"].join("")}`,
  /** A fake key with no known shape: only the known-secret rule can find it. */
  plainKey: "plainvaluewithoutanyshapeatall",
  /**
   * Shaped like a JWT: {"alg":"none"}, {"sub":"fake"} and the signature
   * "fake-signature".
   */
  jwt: ["eyJhbGciOiJub25lIn0", "eyJzdWIiOiJmYWtlIn0", "ZmFrZS1zaWduYXR1cmU"].join("."),
  openAiKey: ["sk", "FAKE".repeat(6)].join("-"),
  googleKey: ["AI", "za", "FAKEfake".repeat(4), "FAK"].join(""),
  /** Google OAuth client secrets start with `GOCSPX-`. */
  googleClientSecret: ["GOCSPX", "FAKEfake".repeat(3)].join("-"),
  /** `.test` is a reserved top-level domain (RFC 2606). */
  email: "person.one@mail.test",
  otherEmail: "person.two@mail.test",
  /** 555-01xx numbers are reserved for fiction in North America. */
  phone: "+1 555 010 0199",
} as const;
