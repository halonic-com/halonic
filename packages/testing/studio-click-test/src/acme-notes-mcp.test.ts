import { spawnSync } from "node:child_process";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { acmeNotesPerl, acmeNotesTool, answerTo } from "./acme-notes-mcp.ts";
import {
  acmeNotesProgram,
  acmeNotesText,
  withAcmeNotes,
  withoutAcmeNotes,
} from "./steps/acme-notes-seed.ts";

const request = (id: number, method: string, params?: unknown) =>
  JSON.stringify({ jsonrpc: "2.0", id, method, ...(params === undefined ? {} : { params }) });

function hasPerl(): boolean {
  return spawnSync("perl", ["-v"]).status === 0;
}

verifies("studio-click-test.library-host-waiting-steps", () => {
  it("answers initialize with the client's version when it knows it, else its own", () => {
    expect(answerTo(request(1, "initialize", { protocolVersion: "2025-11-25" }))).toMatchObject({
      id: 1,
      result: { protocolVersion: "2025-11-25", capabilities: { tools: {} } },
    });
    expect(answerTo(request(2, "initialize", { protocolVersion: "1999-01-01" }))).toMatchObject({
      result: { protocolVersion: "2025-06-18" },
    });
  });

  it("lists read_note alone and answers a call with one text", () => {
    expect(answerTo(request(3, "tools/list"))).toEqual({
      jsonrpc: "2.0",
      id: 3,
      result: { tools: [acmeNotesTool] },
    });
    expect(answerTo(request(4, "tools/call", { name: "read_note" }))).toMatchObject({
      result: { content: [{ type: "text" }] },
    });
    expect(answerTo(request(5, "ping"))).toEqual({ jsonrpc: "2.0", id: 5, result: {} });
  });

  it("answers no notification, and an error to an unknown method or a line that isn't a request", () => {
    expect(answerTo(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }))).toBe(
      undefined,
    );
    expect(answerTo(request(6, "resources/list"))).toMatchObject({
      id: 6,
      error: { code: -32601 },
    });
    expect(answerTo("not json")).toMatchObject({ id: null, error: { code: -32700 } });
  });

  it("starts Perl with the program, written into the connector as quoted strings kept as they are", () => {
    expect(acmeNotesProgram).toEqual({ command: "perl", args: ["-e", acmeNotesPerl] });
    const text = acmeNotesText({ command: "perl", args: ["-e", 'print "a\\n";\n'] });
    expect(text).toContain('    command: "perl"\n');
    expect(text).toContain('    args: ["-e","print \\"a\\\\n\\";\\n"]\n');
  });

  // The program runs in Halonic's WSL distro; the test runs it with this machine's Perl, when it
  // has one (Linux and macOS runners do), and checks it answers each line as `answerTo` does.
  it.runIf(hasPerl())("answers every line as answerTo does when Perl runs it", () => {
    const lines = [
      request(1, "initialize", { protocolVersion: "2025-11-25" }),
      request(2, "initialize", { protocolVersion: "1999-01-01" }),
      JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
      JSON.stringify({ jsonrpc: "2.0", id: "list", method: "tools/list" }),
      request(4, "tools/call", { name: "read_note", arguments: { id: "note-1" } }),
      request(5, "ping"),
      request(6, "resources/list"),
      "not json",
    ];
    const run = spawnSync("perl", ["-e", acmeNotesPerl], {
      input: `${lines.join("\n")}\n`,
      encoding: "utf8",
    });
    expect(run.stderr).toBe("");
    const answers = run.stdout
      .trimEnd()
      .split("\n")
      .map((line) => JSON.parse(line));
    expect(answers).toEqual(lines.map(answerTo).filter((answer) => answer !== undefined));
  });

  it("adds the connector to the Reporter in its own line ends, and takes it away again", () => {
    const windows = "id: reporter\r\nname: Reporter\r\n";
    const added = withAcmeNotes(windows);
    expect(added).toBe(`${windows}connectors: [acme-notes]\r\n`);
    expect(withoutAcmeNotes(added ?? "")).toBe(windows);
    expect(withAcmeNotes("id: reporter")).toBe("id: reporter\nconnectors: [acme-notes]\n");
    expect(withAcmeNotes("id: reporter\nconnectors: [notes]\n")).toBe(undefined);
  });
});
