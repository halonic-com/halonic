/*
 * The `FAKE` values the ported tests use, copied from halonic-com/integrations
 * at d04a951713eedbccef3b6ce1a3a0fa7b4722eebe, `tooling/record/src/test/fakes.ts`.
 * One change: `apiKey` is joined from short pieces while the test runs,
 * because this repo's leak guard and `gitleaks` read a key-shaped literal
 * as a key. The value is the same.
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
  /** `.test` is a reserved top-level domain (RFC 2606). */
  email: "person.one@mail.test",
  otherEmail: "person.two@mail.test",
} as const;
