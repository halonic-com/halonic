import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { parsedValue, problemsOf, summary, yaml } from "../../test/parse.spec.ts";

verifies("format.agent-file", () => {
  it("fills in every default of a minimal agent", () => {
    expect(parsedValue("agent", yaml("id: clerk", "name: Clerk"))).toEqual({
      version: 1,
      id: "clerk",
      name: "Clerk",
      params: {},
      instructions: "",
      skills: [],
      knowledge: [],
      connectors: [],
      runLogs: false,
      collections: [],
      subagents: [],
      methods: {},
      output: { type: "text" },
      maxSteps: 6,
    });
  });

  it("fills in a method's input and output, and a character's look", () => {
    const text = yaml(
      "id: clerk",
      "name: Clerk",
      "methods:",
      "  extract:",
      "    instructions: Read the invoice.",
      "character: { colors: ['#3B82F6', '#8B5CF6'] }",
    );
    const agent = parsedValue("agent", text);
    expect(agent.methods["extract"]).toEqual({
      input: [],
      instructions: "Read the invoice.",
      output: "text",
    });
    expect(agent.character).toEqual({
      style: "buddy",
      surface: "soft",
      body: "elastic",
      top: "none",
      colors: ["#3B82F6", "#8B5CF6"],
    });
  });

  it("accepts a method that answers with typed JSON fields", () => {
    const text = yaml(
      "id: clerk",
      "name: Clerk",
      "methods:",
      "  extract:",
      "    instructions: Read it.",
      "    output: { vendor: string, amount: number, note: string? }",
    );
    expect(parsedValue("agent", text).methods["extract"]?.output).toEqual({
      vendor: "string",
      amount: "number",
      note: "string?",
    });
  });

  it("refuses a choice output without options", () => {
    const text = yaml(
      "id: reviewer",
      "name: Reviewer",
      "output:",
      "  type: choice",
      "  options: []",
    );
    expect(summary(problemsOf("agent", text))).toEqual(["output.options too_small 5"]);
  });

  it("refuses an unknown output type at the output", () => {
    const text = yaml("id: reviewer", "name: Reviewer", "output:", "  type: xml");
    expect(summary(problemsOf("agent", text))).toEqual(["output.type invalid_union 4"]);
  });

  it("refuses a method name with capitals, a bad colour and too many steps", () => {
    const text = yaml(
      "id: clerk",
      "name: Clerk",
      "maxSteps: 201",
      "methods:",
      "  Extract:",
      "    instructions: Read it.",
      "character: { colors: [blue, '#8B5CF6'] }",
    );
    expect(summary(problemsOf("agent", text))).toEqual([
      "methods.Extract invalid_key 6",
      "maxSteps too_big 3",
      "character.colors.0 invalid_format 7",
    ]);
  });

  it("refuses Halonic's own collections, whose names start with _", () => {
    const text = yaml(
      "id: clerk",
      "name: Clerk",
      "collections: [invoices, _tokens, _google_setups]",
    );
    expect(summary(problemsOf("agent", text))).toEqual([
      "collections.1 invalid_format 3",
      "collections.2 invalid_format 3",
    ]);
  });

  it("accepts an agent id of 64 characters", () => {
    const longest = "a".repeat(64);
    expect(parsedValue("agent", yaml(`id: ${longest}`, "name: Long")).id).toBe(longest);
  });

  it("refuses an agent id over 64 characters, saying why", () => {
    const problems = problemsOf("agent", yaml(`id: ${"a".repeat(65)}`, "name: Long"));
    expect(summary(problems)).toEqual(["id too_big 1"]);
    expect(problems[0]?.message).toContain("so the agent's folder fits in a Windows path");
  });

  it.each(["con", "prn", "aux", "nul", "com0", "com9", "lpt1"])(
    "refuses the Windows device name %s as an agent id, saying why",
    (deviceName) => {
      const problems = problemsOf("agent", yaml(`id: ${deviceName}`, "name: D"));
      expect(summary(problems)).toEqual(["id invalid_format 1"]);
      expect(problems[0]?.message).toContain("Windows doesn't keep for a device");
    },
  );

  it.each(["console", "auxiliary", "com10", "lpt", "nul-1"])(
    "accepts %s, which only starts like a Windows device name",
    (name) => {
      expect(parsedValue("agent", yaml(`id: ${name}`, "name: N")).id).toBe(name);
    },
  );

  it("refuses a method without instructions", () => {
    const text = yaml("id: clerk", "name: Clerk", "methods:", "  extract:", "    input: [file]");
    expect(summary(problemsOf("agent", text))).toEqual([
      "methods.extract.instructions invalid_type 4",
    ]);
  });
});

const anthropicKey = `sk-ant-api03-${"Q7x2Lm9Kp4Rt8Vw3Zc6Nb5Hj1Fd0GsYa".repeat(2)}AA`;

verifies("format.keys-in-model-settings", () => {
  it("refuses a key in params.extra, at its own path, pointing to the provider's secret", () => {
    const text = yaml(
      "id: clerk",
      "name: Clerk",
      `params: { extra: { apiKey: '${anthropicKey}' } }`,
    );
    const problems = problemsOf("agent", text);
    expect(summary(problems)).toEqual(["params.extra.apiKey value-looks-like-key 3"]);
    expect(problems[0]?.message).toContain("provider's secret");
    expect(problems[0]?.message).not.toContain(anthropicKey.slice(13, 30));
  });

  it("passes plain params", () => {
    const text = yaml(
      "id: clerk",
      "name: Clerk",
      "params: { temperature: 0.2, extra: { mode: fast } }",
    );
    expect(parsedValue("agent", text).params).toEqual({
      temperature: 0.2,
      extra: { mode: "fast" },
    });
  });
});
