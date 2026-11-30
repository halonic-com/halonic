import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { parsedValue, problemsOf, summary, yaml } from "../../test/parse.spec.ts";
import { providerTypes } from "./types.ts";

verifies("format.provider-file", () => {
  it("fills in local and options", () => {
    expect(parsedValue("provider", yaml("id: mock", "type: mock"))).toEqual({
      version: 1,
      id: "mock",
      type: "mock",
      local: false,
      options: {},
    });
  });

  it("refuses a base URL that isn't a URL", () => {
    const text = yaml("id: local-llm", "type: openai-compatible", "baseUrl: not a url");
    expect(summary(problemsOf("provider", text))).toEqual(["baseUrl invalid_format 3"]);
  });

  it("refuses a base URL without http:// or https://, on its line", () => {
    const text = yaml("id: ollama", "type: ollama", "baseUrl: localhost:11434");
    const [problem, ...others] = problemsOf("provider", text);
    expect(others).toEqual([]);
    expect(problem).toMatchObject({ code: "provider-base-url", path: ["baseUrl"], line: 3 });
    expect(problem?.message).toBe(
      "baseUrl needs http:// or https://, such as http://localhost:11434",
    );
  });

  it("accepts a base URL with http:// or https://", () => {
    for (const baseUrl of ["http://localhost:11434", "https://llm.example.com/v1"]) {
      const text = yaml("id: local", "type: openai-compatible", `baseUrl: ${baseUrl}`);
      expect(parsedValue("provider", text).baseUrl).toBe(baseUrl);
    }
  });

  it("refuses a provider without a type", () => {
    expect(summary(problemsOf("provider", yaml("id: mock")))).toEqual(["type invalid_type 1"]);
  });

  it("refuses a type Halonic can't call, on its line, listing the types it can", () => {
    const [problem, ...others] = problemsOf("provider", yaml("id: mock", "type: antropic"));
    expect(others).toEqual([]);
    expect(problem).toMatchObject({ code: "provider-type", path: ["type"], line: 2 });
    expect(problem?.message).toBe(
      "Halonic can't call provider type antropic: set type in providers/mock.yaml to one of anthropic, openai, openai-compatible, ollama, lmstudio or mock",
    );
  });

  it("accepts every type Halonic can call", () => {
    for (const type of providerTypes) {
      expect(parsedValue("provider", yaml("id: p", `type: ${type}`)).type).toBe(type);
    }
  });

  it("refuses an API key written into the file instead of a secret name", () => {
    const text = yaml("id: openai", "type: openai", "apiKey: sk-test");
    const [problem] = problemsOf("provider", text);
    expect(problem).toMatchObject({ code: "unrecognized_keys", path: [], keys: ["apiKey"] });
  });
});

verifies("format.provider-searches-web", () => {
  const openRouter = (...lines: string[]) =>
    yaml("id: openrouter", "type: openai-compatible", ...lines);

  it("leaves searchesWeb out when the file does", () => {
    expect(parsedValue("provider", openRouter())).not.toHaveProperty("searchesWeb");
  });

  it("keeps the listed model ids in order", () => {
    const text = openRouter("searchesWeb: [perplexity/sonar, perplexity/sonar-pro]");
    expect(parsedValue("provider", text).searchesWeb).toEqual([
      "perplexity/sonar",
      "perplexity/sonar-pro",
    ]);
  });

  it("refuses a model id listed twice, at the repeat", () => {
    const text = openRouter("searchesWeb: [perplexity/sonar, perplexity/sonar]");
    const [problem, ...others] = problemsOf("provider", text);
    expect(others).toEqual([]);
    expect(problem).toMatchObject({ code: "duplicate", path: ["searchesWeb", 1], line: 3 });
    expect(problem?.message).toBe(
      "searchesWeb lists perplexity/sonar twice in providers/openrouter.yaml",
    );
  });

  it("refuses an empty model id", () => {
    const [problem] = problemsOf("provider", openRouter('searchesWeb: [""]'));
    expect(problem?.path).toEqual(["searchesWeb", 0]);
  });

  it("refuses a single id instead of a list", () => {
    const [problem] = problemsOf("provider", openRouter("searchesWeb: perplexity/sonar"));
    expect(problem).toMatchObject({ code: "invalid_type", path: ["searchesWeb"] });
  });
});

verifies("format.provider-secret-reserved", () => {
  const anthropic = (secret: string) =>
    yaml("id: anthropic", "type: anthropic", `secret: ${secret}`);

  it.each(["token-key", "serve-password", "halonic_token_acme", "plugin__weather__acme-key"])(
    "refuses the secret name %s, on its line",
    (secret) => {
      const [problem, ...others] = problemsOf("provider", anthropic(secret));
      expect(others).toEqual([]);
      expect(problem).toMatchObject({ code: "secret-name-reserved", path: ["secret"], line: 3 });
      expect(problem?.message).toBe(
        "This secret name belongs to Halonic or to a plugin, so a provider can't use it. Store the key under a name of your own, such as anthropic-api-key.",
      );
    },
  );

  it("accepts a name of the workspace's own", () => {
    expect(parsedValue("provider", anthropic("team-key")).secret).toBe("team-key");
  });
});

// Fake key bodies, built while the test runs, so the leak guard finds nothing.
const randomKey = "Q7x2Lm9K".repeat(4);
const hexKey = "3fa9c1e7".repeat(4);
const anthropicKey = `sk-ant-api03-${"Q7x2Lm9Kp4Rt8Vw3Zc6Nb5Hj1Fd0GsYa".repeat(2)}AA`;

verifies("format.keys-in-model-settings", () => {
  const withBaseUrl = (baseUrl: string) =>
    yaml("id: gateway", "type: openai-compatible", `baseUrl: '${baseUrl}'`);

  it.each([
    `https://models.example.com/v1?key=${randomKey}`,
    `https://models.example.com/v1?mode=fast&api_key=${randomKey}`,
    `https://models.example.com/v1?access_token=${randomKey}#top`,
    `https://models.example.com/v1/${anthropicKey}`,
    `https://models.example.com/v1?key=${randomKey}%2B${randomKey}%3D`,
    `https://models.example.com/v1?api%5Fkey=${randomKey}%2F${randomKey}`,
    `https://models.example.com/v1?note=%E0%A4%A&key=${randomKey}%2B${randomKey}`,
    `https://models.example.com/v1?api_key%E0%A4%A=${randomKey}`,
    `https://${["gateway", randomKey].join(":")}@models.example.com/v1`,
    `https://acme.azure-api.net/openai?subscription-key=${hexKey}`,
    `https://acme.azurewebsites.net/api/chat?code=${randomKey}`,
    `https://models.example.com/v1?mode=fast;key=${randomKey}`,
    `https://models.example.com/v1#key=${randomKey}`,
  ])("refuses a key in the baseUrl %#, once, without repeating it", (baseUrl) => {
    const problems = problemsOf("provider", withBaseUrl(baseUrl));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({ code: "value-looks-like-key", path: ["baseUrl"] });
    expect(problems[0]?.message).toContain("provider's secret");
    expect(problems[0]?.message).not.toContain(randomKey);
  });

  it.each([
    "https://acme.openai.azure.com/openai?api-version=2024-10-01",
    "http://localhost:11434/v1",
    "https://models.example.com/v1?key=fast",
    "https://acme.azurewebsites.net/api/chat?code=abc",
    "https://acme.azure-api.net/openai?subscription-key=none",
    "https://gateway@models.example.com/v1",
    "https://ops:pw@models.example.com/v1",
    "https://models.example.com/v1#section",
  ])("passes the plain baseUrl %s", (baseUrl) => {
    expect(parsedValue("provider", withBaseUrl(baseUrl)).baseUrl).toBe(baseUrl);
  });

  it("checks a baseUrl with nearly a million colons in one pass (HAL-22061)", () => {
    // The schema's URL reads `\` as `/`, the password check doesn't, so the
    // colons sit in what the check takes for the authority. As many as fit
    // under the parser's 1,000,000-character file limit.
    const baseUrl = `https://models.example.com\\${":".repeat(999_900)}`;
    const started = performance.now();
    expect(parsedValue("provider", withBaseUrl(baseUrl)).baseUrl).toBe(baseUrl);
    expect(performance.now() - started).toBeLessThan(1000);
  }, 5000);
});
