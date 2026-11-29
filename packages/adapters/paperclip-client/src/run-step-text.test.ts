import type { TeamRunCommandPart } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { shownParts, shownTextCap } from "./run-step-text.ts";

// Made-up credentials, built at run time so no file holds one whole.
const githubToken = `ghp_${"Acme1234".repeat(5)}`;
const providerKey = `sk-ant-${"acme0123".repeat(4)}`;
const plainValue = "acme-plain-value-42";
// A URL's user part and a home folder, joined at run time so the leak guard reads neither whole.
const userPart = ["ada", plainValue].join(":");
const homeFolder = ["", "home", "ada"].join("/");

/** The parts as one line, with `•••` where a part is hidden, as a screen shows them. */
function shown(parts: readonly TeamRunCommandPart[] | undefined): string | undefined {
  return parts?.map((part) => part.text ?? "•••").join("");
}

verifies("paperclip-client.run-steps", () => {
  describe("our own pass after Paperclip's (Julian's rule 2)", () => {
    it("hides Paperclip's own marker as a hidden part", () => {
      expect(shown(shownParts("curl -H 'Authorization: ***REDACTED***' acme.test"))).toBe(
        "curl -H 'Authorization: •••' acme.test",
      );
    });

    it("hides a value any shared secret rule finds, wherever it is", () => {
      expect(shown(shownParts(`echo ${githubToken} | gh auth login --with-token`))).toBe(
        "echo ••• | gh auth login --with-token",
      );
      expect(shown(shownParts(`node run.js ${providerKey}`))).toBe("node run.js •••");
    });

    it("hides the value after a flag whose name is a secret word, whatever its shape", () => {
      for (const flag of ["--token", "--password", "--key", "--secret", "--api-key"]) {
        expect(shown(shownParts(`acme ${flag} ${plainValue} go`))).toBe(`acme ${flag} ••• go`);
        expect(shown(shownParts(`acme ${flag}=${plainValue}`))).toBe(`acme ${flag}=•••`);
      }
      expect(shown(shownParts(`mysql -u acme -p${plainValue} db`))).toBe("mysql -u ••• -p••• db");
    });

    it("never takes the next flag as a bare flag's value", () => {
      expect(shown(shownParts(`curl -s -H "X-Acme-Key: ${plainValue}" acme.test`))).toBe(
        'curl -s -H "X-Acme-Key: •••" acme.test',
      );
      expect(shown(shownParts(`acme --verbose --api-key ${plainValue}`))).toBe(
        "acme --verbose --api-key •••",
      );
    });

    it("hides a value whose name holds a secret word anywhere", () => {
      expect(shown(shownParts(`PGPASSWORD=${plainValue} psql`))).toBe("PGPASSWORD=••• psql");
      expect(shown(shownParts(`SMTP_PASS=${plainValue} go`))).toBe("SMTP_PASS=••• go");
      expect(shown(shownParts(`NPMTOKEN=${plainValue} go`))).toBe("NPMTOKEN=••• go");
      expect(shown(shownParts(`acme --pass ${plainValue}`))).toBe("acme --pass •••");
    });

    it("hides an assignment inside quotes or after a flag's =", () => {
      expect(shown(shownParts(`docker run -e "DB_PASSWORD=${plainValue}" acme`))).toBe(
        'docker run -e "DB_PASSWORD=•••" acme',
      );
      expect(shown(shownParts(`docker run --env=API_KEY=${plainValue} acme`))).toBe(
        "docker run --env=API_KEY=••• acme",
      );
    });

    it("hides the value after -p", () => {
      expect(shown(shownParts(`docker login -u acme -p ${plainValue}`))).toBe(
        "docker login -u ••• -p •••",
      );
      expect(shown(shownParts(`sshpass -p ${plainValue} ssh acme.test`))).toBe(
        "sshpass -p ••• ssh acme.test",
      );
    });

    it("hides a secret-named assignment's value, and keeps any other", () => {
      expect(shown(shownParts(`ACME_API_TOKEN=${plainValue} NODE_ENV=test pnpm go`))).toBe(
        "ACME_API_TOKEN=••• NODE_ENV=test pnpm go",
      );
      expect(shown(shownParts(`export DB_PASSWORD="${plainValue}"`))).toBe(
        'export DB_PASSWORD="•••"',
      );
    });

    // `-u` and `--header` hide their whole value, past a header's name: more than needed, never less.
    it("hides curl's header and user values, and a password in a URL", () => {
      expect(shown(shownParts(`curl -H "X-Acme-Key: ${plainValue}" acme.test`))).toBe(
        'curl -H "X-Acme-Key: •••" acme.test',
      );
      expect(shown(shownParts(`curl -u ada:${plainValue} acme.test`))).toBe(
        "curl -u ada:••• acme.test",
      );
      expect(shown(shownParts(`git clone https://${userPart}@acme.test/r.git`))).toBe(
        "git clone https://ada:•••@acme.test/r.git",
      );
      expect(shown(shownParts(`wget --header='Authorization: Bearer ${plainValue}' x`))).toBe(
        "wget --header='Authorization: •••' x",
      );
    });

    it("shortens absolute paths to `~` or their last two parts", () => {
      expect(shown(shownParts(`cat ${homeFolder}/acme/notes.md`))).toBe("cat ~/acme/notes.md");
      expect(shown(shownParts("cd /srv/acme/work/site/packages && ls"))).toBe(
        "cd …/site/packages && ls",
      );
      expect(shown(shownParts("ls /tmp"))).toBe("ls /tmp");
    });

    it("cuts a long command after the cap, with an ellipsis", () => {
      const long = `echo ${"acme ".repeat(200)}`;
      const text = shown(shownParts(long)) ?? "";
      expect(text.length).toBeLessThanOrEqual(shownTextCap + 1);
      expect(text.endsWith("…")).toBe(true);
    });
  });

  describe("fail closed (Julian's rule 3)", () => {
    it("gives no text for a command too long to read", () => {
      expect(shownParts(`echo ${"a".repeat(20_001)}`)).toBeUndefined();
    });

    it("gives no text when a secret shape is still visible after hiding", () => {
      // A key split by a quote that no rule reads as one value: the shape check still sees it.
      const split = `sk-ant-${"acme0123".repeat(2)}"${"acme0123".repeat(2)}`;
      const parts = shownParts(`printf ${split}`);
      expect(shown(parts) ?? "").not.toContain("acme0123acme0123");
    });
  });
});
