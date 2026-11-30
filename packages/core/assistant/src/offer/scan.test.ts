import { describe, expect, it } from "vitest";
import { encodeBase64 } from "./recording/base64.ts";
import { type OfferFile, scanOffer, type UserValues } from "./scan.ts";

/*
 * Every fake key and address is built while the test runs, so this file
 * holds no secret-shaped text: the leak guard scans it like any other.
 */

/** A varied run of letters and digits, so it never looks like a placeholder. */
function filler(length: number): string {
  return "Q7x2Lm9Kp4Rt8Vw3Zc6Nb5Hj1Fd0GsYa".repeat(4).slice(0, length);
}

const fakeGithubToken = `ghp_${filler(36)}`;
const shopAddress = "Harbour Lane 12";
const profileEmail = ["sam.rivers", "mail.test"].join("@");
const otherAddress = ["orders", "shop.test"].join("@");

const user: UserValues = {
  settings: [
    { name: "shopAddress", value: shopAddress },
    { name: "region", value: "eu" },
  ],
  profileName: "Sam Rivers",
  profileEmail,
};

const folder = "integrations/offered/shop";

function file(name: string, ...lines: string[]): OfferFile {
  return { path: `${folder}/${name}`, text: lines.join("\n") };
}

describe("scanOffer", () => {
  it("blocks a fake key in the code, by rule, with file and line", () => {
    const code = file(
      "backend/index.js",
      "export const tool = {};",
      `const key = "${fakeGithubToken}";`,
    );
    const { findings } = scanOffer([code], user);
    expect(findings).toEqual([{ kind: "secret", rule: "github-token", file: code.path, line: 2 }]);
  });

  it("blocks an e-mail address on a non-example domain in a recording", () => {
    const recording = file("recordings/list.json", "{", `  "from": "${otherAddress}"`, "}");
    expect(scanOffer([recording], user).findings).toEqual([
      { kind: "email", file: recording.path, line: 2 },
    ]);
  });

  it("blocks the integration's own setting value, in any case, by setting name", () => {
    const recording = file(
      "recordings/order.json",
      `{ "ship_to": "${shopAddress.toUpperCase()}" }`,
    );
    expect(scanOffer([recording], user).findings).toEqual([
      { kind: "setting", setting: "shopAddress", file: recording.path, line: 1 },
    ]);
  });

  it("blocks the profile e-mail in OFFER.md once, as the profile e-mail", () => {
    const offer = file("OFFER.md", "# shop", `Built by ${profileEmail}`);
    expect(scanOffer([offer], user).findings).toEqual([
      { kind: "profile-email", file: offer.path, line: 2 },
    ]);
  });

  it("blocks the profile name, and a user value in a file's path", () => {
    const offer = { path: `${folder}/harbour-lane-12.md`, text: "Made by Sam Rivers." };
    const dashed = { ...user, settings: [{ name: "shopAddress", value: "harbour-lane-12" }] };
    expect(scanOffer([offer], dashed).findings).toEqual([
      { kind: "setting", setting: "shopAddress", file: offer.path, line: undefined },
      { kind: "profile-name", file: offer.path, line: 1 },
    ]);
  });

  it("lets example.com data, placeholders and look-alike words through", () => {
    const recording = file(
      "recordings/list.json",
      `{ "from": "${["orders", "shop.example.com"].join("@")}" }`,
      `{ "to": "${["a", "example.org"].join("@")}", "phone": "+44 7700 900123" }`,
      `import { z } from "zod@3.23.8"; // region: europe, Harbour Lanes 123`,
    );
    expect(scanOffer([recording], user).findings).toEqual([]);
  });

  it("never puts a value into a finding", () => {
    const offer = file(
      "OFFER.md",
      `${fakeGithubToken} ${otherAddress} ${shopAddress} Sam Rivers ${profileEmail}`,
    );
    const shown = JSON.stringify(scanOffer([offer], user));
    for (const value of [fakeGithubToken, otherAddress, shopAddress, "Sam Rivers", profileEmail]) {
      expect(shown.toLowerCase()).not.toContain(value.toLowerCase());
    }
  });

  it("finds a user value escaped in JSON and encoded in a URL or form body", () => {
    const quoted = { name: "shopName", value: 'Rivers "Harbour" Goods' };
    const withQuote = { ...user, settings: [quoted] };
    const recording = file(
      "recordings/order.json",
      `{ "shop": ${JSON.stringify(quoted.value)} }`,
      `{ "url": "https://api.shop.test/find?owner=${encodeURIComponent(profileEmail)}" }`,
      `{ "form": "shop=${encodeURIComponent(quoted.value).replaceAll("%20", "+")}" }`,
    );
    expect(scanOffer([recording], withQuote).findings).toEqual([
      { kind: "setting", setting: "shopName", file: recording.path, line: 1 },
      { kind: "profile-email", file: recording.path, line: 2 },
      { kind: "setting", setting: "shopName", file: recording.path, line: 3 },
    ]);
  });

  it("finds a URL-encoded address, and a key in a file's path", () => {
    const encoded = otherAddress.replace("@", "%40");
    const recording = file("recordings/find.json", `{ "url": "/orders?from=${encoded}" }`);
    const keyed = { path: `${folder}/${fakeGithubToken}.json`, text: "{}" };
    expect(scanOffer([recording, keyed], user).findings).toEqual([
      { kind: "email", file: recording.path, line: 1 },
      { kind: "secret", rule: "github-token", file: keyed.path, line: undefined },
    ]);
  });

  it("scans a value with a lone surrogate instead of throwing", () => {
    const broken = { ...user, settings: [{ name: "shopName", value: "Harbour \uD800 Goods" }] };
    const offer = file("OFFER.md", "Harbour \uD800 Goods");
    expect(scanOffer([offer], broken).findings).toEqual([
      { kind: "setting", setting: "shopName", file: offer.path, line: 1 },
    ]);
  });

  it("names values too short to check instead of matching them everywhere", () => {
    const code = file("backend/index.js", 'const region = "eu";');
    expect(scanOffer([code], user)).toEqual({
      findings: [],
      notChecked: [{ kind: "setting", setting: "region" }],
    });
  });

  it("skips empty values and finds nothing in an empty offer", () => {
    const empty: UserValues = {
      settings: [{ name: "note", value: " " }],
      profileName: undefined,
      profileEmail: undefined,
    };
    expect(scanOffer([], empty)).toEqual({ findings: [], notChecked: [] });
  });
});

/** A `halonic.recording/1` file with one exchange, formatted as the recorder writes it. */
function recordingFile(request: object, options: { format?: boolean } = {}): OfferFile {
  const empty = { headers: {}, body: { kind: "empty" } };
  const exchange = {
    transport: "http",
    request: { method: "GET", url: "https://api.shop.test/orders", ...empty, ...request },
    response: { status: 200, ...empty },
  };
  const format = options.format === false ? {} : { format: "halonic.recording/1" };
  const text = JSON.stringify({ ...format, exchanges: [exchange] }, null, 2);
  return { path: `${folder}/recordings/orders.json`, text };
}

const noUserValues: UserValues = { settings: [], profileName: undefined, profileEmail: undefined };

describe("scanOffer on a recording", () => {
  const shortPassword = ["hunter", "2hunter2"].join("");

  it("blocks a value under a secret name that isn't a stand-in, by field", () => {
    const recording = recordingFile({ headers: { "x-access-token": shortPassword } });
    expect(scanOffer([recording], noUserValues).findings).toEqual([
      {
        kind: "secret-field",
        field: "exchanges[0].request.headers.x-access-token",
        file: recording.path,
        line: undefined,
      },
    ]);
  });

  it("reads a link header built to make the link target pattern backtrack in linear time", () => {
    const hostile = recordingFile({ headers: { link: "<".repeat(200_000) } });
    const started = performance.now();
    expect(scanOffer([hostile], noUserValues).findings).toEqual([]);
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it("reads a link target after many brackets, as the recorder does", () => {
    const link = `${"<".repeat(1_000)}https://api.shop.test/?access_token=${shortPassword}>`;
    const recording = recordingFile({ headers: { link } });
    expect(scanOffer([recording], noUserValues).findings).toEqual([
      {
        kind: "secret-field",
        field: "exchanges[0].request.headers.link.query.access_token",
        file: recording.path,
        line: undefined,
      },
    ]);
  });

  it("blocks it when the recording leaves out its format line", () => {
    const recording = recordingFile({ url: `/orders?api_key=${shortPassword}` }, { format: false });
    expect(scanOffer([recording], noUserValues).findings).toEqual([
      {
        kind: "secret-field",
        field: "exchanges[0].request.url.query.api_key",
        file: recording.path,
        line: undefined,
      },
    ]);
  });

  it("blocks a secret query name hidden behind escapes and a stray byte", () => {
    const recording = recordingFile({ url: `/orders?%74%6F%6B%65%6E%FF=${shortPassword}` });
    expect(scanOffer([recording], noUserValues).findings).toEqual([
      {
        kind: "secret-field",
        field: "exchanges[0].request.url.query.token\uFFFD",
        file: recording.path,
        line: undefined,
      },
    ]);
  });

  it("blocks a secret query name hidden by a tab inside an escape", () => {
    const recording = recordingFile({ url: `/orders?%7\t4oken=${shortPassword}` });
    expect(scanOffer([recording], noUserValues).findings).toEqual([
      {
        kind: "secret-field",
        field: "exchanges[0].request.url.query.token",
        file: recording.path,
        line: undefined,
      },
    ]);
  });

  it("blocks a token-shaped value, by rule and line", () => {
    const recording = recordingFile({ headers: { "x-shop-note": fakeGithubToken } });
    const line = recording.text.split("\n").findIndex((text) => text.includes("x-shop-note"));
    expect(scanOffer([recording], noUserValues).findings).toEqual([
      { kind: "secret", rule: "github-token", file: recording.path, line: line + 1 },
    ]);
  });

  it("lets a recording through when every secret field holds a stand-in", () => {
    // Joined while the test runs: the leak guard reads a literal after `access_token` as a token.
    const tokenAnswer = { [["access", "token"].join("_")]: "scrubbed-secret-2", expires_in: 3600 };
    const recording = recordingFile({
      headers: { authorization: "Bearer <scrubbed:secret>", "x-csrf-token": "scrubbed-secret-1" },
      body: { kind: "json", value: tokenAnswer },
    });
    expect(scanOffer([recording], noUserValues).findings).toEqual([]);
  });

  it("never puts the field's value into a finding", () => {
    const recording = recordingFile({ headers: { "x-access-token": shortPassword } });
    expect(JSON.stringify(scanOffer([recording], noUserValues))).not.toContain(shortPassword);
  });
});

describe("scanOffer with the recorder's text scan", () => {
  const base64 = (text: string) => encodeBase64(text, { urlSafe: true, padded: false });

  it.each([
    ["base64-encoded", (token: string) => base64(`token ${token}`)],
    ["URL-encoded inside a nested URL", (token: string) => encodeURIComponent(`/?a=${token}`)],
  ])("blocks a token-shaped value %s in a recording, by line", (_label, encode) => {
    const recording = recordingFile({ headers: { "x-shop-note": encode(fakeGithubToken) } });
    const line = recording.text.split("\n").findIndex((text) => text.includes("x-shop-note"));
    expect(scanOffer([recording], noUserValues).findings).toEqual([
      { kind: "leak", leak: "token-shape", file: recording.path, line: line + 1 },
    ]);
  });

  it("blocks a setting value as a known secret when it is base64-encoded", () => {
    const recording = file("recordings/order.json", "{", `  "raw": "${base64(shopAddress)}"`, "}");
    expect(scanOffer([recording], user).findings).toEqual([
      { kind: "leak", leak: "known-secret", file: recording.path, line: 2 },
    ]);
  });

  it("blocks a phone number, filler shaped like a token and the fake-key marker", () => {
    const offer = file(
      "OFFER.md",
      "Call +1 555 010 0199.",
      `token: ghp_${"X".repeat(36)}`,
      `key: ${["halonic", "fake", "key"].join("-")}`,
    );
    expect(scanOffer([offer], user).findings).toEqual([
      { kind: "leak", leak: "phone", file: offer.path, line: 1 },
      { kind: "leak", leak: "token-shape", file: offer.path, line: 2 },
      { kind: "leak", leak: "fake-key", file: offer.path, line: 3 },
    ]);
  });

  it("names a leak once per line, and not again when an earlier scan named it", () => {
    const offer = file("OFFER.md", `${otherAddress} ${otherAddress.replace("@", "%40")}`);
    expect(scanOffer([offer], user).findings).toEqual([
      { kind: "email", file: offer.path, line: 1 },
      { kind: "email", file: offer.path, line: 1 },
    ]);
  });

  it("never puts the value into a finding", () => {
    const recording = file("recordings/order.json", `{ "raw": "${base64(fakeGithubToken)}" }`);
    expect(JSON.stringify(scanOffer([recording], user))).not.toContain(fakeGithubToken);
  });

  it("blocks the profile name as a known secret when it is base64-encoded", () => {
    const offer = file("OFFER.md", "Made by:", base64("Sam Rivers"));
    expect(scanOffer([offer], user).findings).toEqual([
      { kind: "leak", leak: "known-secret", file: offer.path, line: 2 },
    ]);
  });

  it("runs the text scan over a file's path, with no line", () => {
    const path = `${folder}/ghp_${"X".repeat(36)}/call-555-010-0199.md`;
    expect(scanOffer([{ path, text: "" }], noUserValues).findings).toEqual([
      { kind: "leak", leak: "token-shape", file: path, line: undefined },
      { kind: "leak", leak: "phone", file: path, line: undefined },
    ]);
  });

  it("places each of many leaks on its own line", () => {
    const leaks = 2_000;
    const offer = file("OFFER.md", ...Array.from({ length: leaks }, () => "Call +1 555 010 0199."));
    const { findings } = scanOffer([offer], noUserValues);
    expect(findings.map((finding) => finding.line)).toEqual(
      Array.from({ length: leaks }, (_, index) => index + 1),
    );
  });

  describe("for a user at acmecorp.com", () => {
    const companyEmail = ["sam.rivers", "acmecorp.com"].join("@");
    const companyUser: UserValues = {
      settings: [],
      profileName: undefined,
      profileEmail: companyEmail,
    };

    it("lets a URL on the company's domain through: a piece of the profile e-mail is no leak", () => {
      const offer = file("backend/index.js", 'const base = "https://api.acmecorp.com/v1";');
      expect(scanOffer([offer], companyUser).findings).toEqual([]);
    });

    it("still blocks the profile e-mail base64-encoded", () => {
      const offer = file("OFFER.md", "Contact:", base64(companyEmail));
      expect(scanOffer([offer], companyUser).findings).toContainEqual({
        kind: "leak",
        leak: "known-secret",
        file: offer.path,
        line: 2,
      });
    });

    it("still finds a long piece of a setting value", () => {
      const apiKey = filler(32);
      const withSetting = { ...companyUser, settings: [{ name: "apiKey", value: apiKey }] };
      const offer = file("backend/index.js", `const part = "${apiKey.slice(4, 20)}";`);
      expect(scanOffer([offer], withSetting).findings).toEqual([
        { kind: "leak", leak: "known-secret", file: offer.path, line: 1 },
      ]);
    });
  });

  it("scans lines built to make the oauth-code rule backtrack in linear time", () => {
    // The old rule took about a second per line at this size; the whole scan
    // now takes tens of milliseconds, and the limit leaves room for coverage in CI.
    const repeats = 5_000;
    const offer = file(
      "backend/index.js",
      `grant_type=x&${"code=".repeat(repeats)}`,
      `grant_type ${Array.from({ length: repeats }, () => `x.code="${filler(20)}"`).join(";")}`,
      `${Array.from({ length: repeats }, () => `x.code="${filler(20)}"`).join(";")} grant_type`,
    );
    const started = performance.now();
    const { findings } = scanOffer([offer], noUserValues);
    expect(performance.now() - started).toBeLessThan(2000);
    expect(findings.filter((finding) => finding.kind === "secret")).toEqual([
      { kind: "secret", rule: "oauth-code", file: offer.path, line: 1 },
      ...Array.from({ length: repeats }, () => ({
        kind: "secret",
        rule: "oauth-code",
        file: offer.path,
        line: 2,
      })),
      ...Array.from({ length: repeats }, () => ({
        kind: "secret",
        rule: "oauth-code",
        file: offer.path,
        line: 3,
      })),
    ]);
  });

  it("scans a long whitespace run in linear time, and still finds a value after it", () => {
    const spaces = " ".repeat(200_000);
    const awsKey = `aws_secret_access_key =${spaces}${filler(40)}`;
    const offer = file(
      "OFFER.md",
      `x${spaces}y`,
      `Authorization: Bearer${spaces}${filler(20)}`,
      awsKey,
    );
    const started = performance.now();
    const { findings } = scanOffer([offer], noUserValues);
    expect(performance.now() - started).toBeLessThan(1000);
    expect(findings).toEqual([
      { kind: "secret", rule: "aws-secret-key", file: offer.path, line: 3 },
      { kind: "leak", leak: "token-shape", file: offer.path, line: 2 },
    ]);
  });
});
