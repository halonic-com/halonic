import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { readTokens, type TokenEntry, tokenDue } from "./tokens.ts";

const entry = `tokens:
  - name: release
    provider: GitHub
    purpose: Publishes the release
    scopes: [contents:write]
    stored_in: [GitHub Actions secret]
    used_in: [release workflow]
    owner: Liam
    created: 2026-09-01
`;

function token(fields: Partial<TokenEntry> = {}): TokenEntry {
  return {
    name: "release",
    provider: "GitHub",
    purpose: "Publishes the release",
    scopes: [],
    storedIn: [],
    usedIn: [],
    owner: "Liam",
    created: "2026-09-01",
    broad: false,
    ...fields,
  };
}

verifies("workspace.tokens", () => {
  describe("readTokens", () => {
    it("reads an entry's metadata", () => {
      const read = readTokens(entry);
      expect(read.ok && read.value[0]).toMatchObject({
        name: "release",
        storedIn: ["GitHub Actions secret"],
        created: "2026-09-01",
        broad: false,
      });
    });

    it("refuses a value that looks like a token, naming only its kind and place", () => {
      const key = `ghp_${"A1b2C3d4".repeat(4)}`;
      const read = readTokens(entry.replace("Publishes the release", key));
      expect(read).toEqual({
        ok: false,
        error: { kind: "secret", line: 4, shape: "github-token" },
      });
      expect(JSON.stringify(read)).not.toContain(key);
    });

    it("refuses a secret-shaped key without naming it", () => {
      const key = `ghp_${"A1b2C3d4".repeat(4)}`;
      const read = readTokens(`${entry}    ${key}: x\n`);
      expect(read).toEqual({
        ok: false,
        error: { kind: "secret", line: 10, shape: "github-token" },
      });
      expect(JSON.stringify(read)).not.toContain(key);
    });

    it("refuses a secret-shaped value in a comment", () => {
      const key = `ghp_${"A1b2C3d4".repeat(4)}`;
      const read = readTokens(`# old value: ${key}\n${entry}`);
      expect(read).toEqual({
        ok: false,
        error: { kind: "secret", line: 1, shape: "github-token" },
      });
    });

    it("refuses a secret-shaped value in a file that doesn't parse", () => {
      const read = readTokens(`tokens: [\n  sk-ant-${"Zx9".repeat(8)}\n`);
      expect(read.ok || read.error).toMatchObject({ kind: "secret", line: 2 });
    });

    it("refuses a secret-shaped value even under an unknown key", () => {
      const read = readTokens(`${entry}    value: sk-ant-${"Zx9".repeat(8)}\n`);
      expect(read.ok || read.error.kind).toBe("secret");
    });

    it("refuses a field tokens.yaml doesn't have", () => {
      const read = readTokens(`${entry}    value: hidden\n`);
      expect(read.ok || read.error).toMatchObject({ kind: "shape", path: "tokens[0].value" });
    });

    it("refuses a date that isn't a real day", () => {
      const read = readTokens(entry.replace("2026-09-01", "2026-02-30"));
      expect(read.ok || read.error).toMatchObject({ kind: "shape", path: "tokens[0].created" });
    });

    it("reads an empty file as no tokens", () => {
      expect(readTokens("")).toEqual({ ok: true, value: [] });
    });
  });

  describe("tokenDue", () => {
    it("reviews 90 days after creation by default", () => {
      expect(tokenDue(token(), "2026-09-01")).toMatchObject({
        dueOn: "2026-11-30",
        reason: "review",
        daysLeft: 90,
        level: "ok",
      });
    });

    it("reviews a broad token after 30 days", () => {
      expect(tokenDue(token({ broad: true }), "2026-09-01").dueOn).toBe("2026-10-01");
    });

    it("gives a notice within 30 days and a review within 7", () => {
      const due = token({ nextReview: "2026-12-31" });
      expect(tokenDue(due, "2026-11-30").level).toBe("ok");
      expect(tokenDue(due, "2026-12-01").level).toBe("notice");
      expect(tokenDue(due, "2026-12-24").level).toBe("review");
      expect(tokenDue(due, "2027-01-05")).toMatchObject({ level: "review", daysLeft: -5 });
    });

    it("is due at the expiry when it comes before the review", () => {
      const due = tokenDue(token({ expires: "2026-10-10" }), "2026-10-05");
      expect(due).toMatchObject({ dueOn: "2026-10-10", reason: "expires", level: "review" });
    });
  });
});
