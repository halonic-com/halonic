import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkStepGate, routesOf } from "@halonicjs/action-steppers";
import { parse } from "@halonicjs/schema-kit";
import { FakeActionSender } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import {
  recordedCloudflareAnswers,
  recordedCloudflareCalls,
} from "../cloudflare-replay.test-helper.ts";
import { parseGithubRecording } from "../github-replay.test-helper.ts";
import { manualGuideFor } from "../guide.test-helper.ts";
import { definition } from "./set-dns-record.ts";

const zoneId = "1111222233334444aaaabbbbccccdddd";
const recordId = "5555666677778888eeeeffff00001111";
const parameters = {
  accountId: "0123456789abcdef0123456789abcdef",
  zone: "acme.example",
  zoneId,
  recordId,
  type: "A",
  name: "www.acme.example",
  content: "192.0.2.20",
};
const checkPlaceholders = { zoneId, type: "A", name: "www.acme.example" };
// What the request's `expect` saw when the agent filed it.
const expected = { content: "192.0.2.10" };
const fixtureFolder = join(
  import.meta.dirname,
  "..",
  "..",
  "fixtures",
  "cloudflare-set-dns-record",
);

/**
 * A fake sender signed in to Cloudflare that answers each call with the
 * recording's next exchange, read as the shell reads Cloudflare's envelope.
 */
async function replay(scenario: string) {
  const text = readFileSync(join(fixtureFolder, `${scenario}.json`), "utf8");
  const recording = parseGithubRecording(text);
  const sender = new FakeActionSender({
    routes: routesOf(definition),
    signInAs: { cloudflare: "acme-ops" },
    answer: recordedCloudflareAnswers(recording),
  });
  await sender.signIn("cloudflare");
  return { sender, recorded: recordedCloudflareCalls(recording) };
}

/** Runs the check, then asks the gate whether the change may run, as the stepper does. */
async function checkThenGate(scenario: string, expect: Record<string, string> = expected) {
  const { sender, recorded } = await replay(scenario);
  const read = await sender.send({
    definition: definition.id,
    version: 1,
    step: 1,
    placeholders: checkPlaceholders,
  });
  const kept = new Map([[1, read.outcome === "answered" ? read.kept : {}]]);
  return { sender, recorded, read, gate: checkStepGate(definition, 2, expect, kept, parameters) };
}

const change = (sender: FakeActionSender) =>
  sender.send({
    definition: definition.id,
    version: 1,
    step: 2,
    placeholders: { zoneId, recordId },
    body: { content: "192.0.2.20" },
  });

verifies("action-catalog.cloudflare-set-dns-record", () => {
  describe("cloudflare.set-dns-record@1", () => {
    it("reads the one record, previews before and after, then changes only its content", async () => {
      const { sender, recorded, read, gate } = await checkThenGate("read-and-change");
      const kept = {
        id: recordId,
        type: "A",
        name: "www.acme.example",
        content: "192.0.2.10",
        total_count: 1,
      };
      expect(read).toEqual({ outcome: "answered", status: 200, kept });
      expect(gate).toEqual({ ok: true });
      expect(definition.preview(parameters, kept)[1]).toBe(
        "Content of the A record `www.acme.example` today: `192.0.2.10`. After: `192.0.2.20`.",
      );
      expect(await change(sender)).toEqual({
        outcome: "answered",
        status: 200,
        kept: { id: recordId, content: "192.0.2.20" },
      });
      expect(sender.sent).toEqual(recorded);
      expect(sender.sent[0]?.path).toBe(
        `/zones/${zoneId}/dns_records?type=A&name.exact=www.acme.example`,
      );
      expect(sender.sent[1]?.body).toEqual({ content: "192.0.2.20" });
    });

    it("stops before the change when the record changed since the request", async () => {
      const { read, gate } = await checkThenGate("content-changed");
      expect(read).toMatchObject({ outcome: "answered", kept: { content: "198.51.100.7" } });
      expect(gate).toMatchObject({
        ok: false,
        check: 1,
        cause: "expect",
        message: 'This changed since the request: "content".',
      });
    });

    it("stops when Cloudflare's one record has another name than the request", async () => {
      expect((await checkThenGate("other-name")).gate).toMatchObject({
        ok: false,
        cause: "requires",
        message: "Cloudflare's record doesn't have the name this request changes.",
      });
    });

    it("stops when Cloudflare finds two records of this type and name", async () => {
      const { read, gate } = await checkThenGate("two-records");
      expect(read).toEqual({
        outcome: "answered",
        status: 200,
        kept: {},
        unusable: "more-than-one",
      });
      expect(gate).toMatchObject({ ok: false, check: 1, cause: "expect" });
    });

    it("stops when the record was replaced by another with the same content", async () => {
      expect((await checkThenGate("record-replaced")).gate).toMatchObject({
        ok: false,
        cause: "requires",
        message: "Cloudflare's record of this type and name isn't the one this request changes.",
      });
    });

    it("stops when the record is gone: its content changed since the request", async () => {
      expect((await checkThenGate("no-record")).gate).toMatchObject({
        ok: false,
        cause: "expect",
        message: 'This changed since the request: "content".',
      });
    });

    it("stops with its own reason when Cloudflare counts no record", () => {
      const record = { id: recordId, type: "A", name: "www.acme.example", content: "192.0.2.10" };
      const kept = new Map([[1, { ...record, total_count: 0 }]]);
      expect(checkStepGate(definition, 2, expected, kept, parameters)).toMatchObject({
        ok: false,
        cause: "requires",
        message: "Cloudflare has no record of this type and name in the zone to change.",
      });
    });

    it("can't run without the content the request saw", async () => {
      expect((await checkThenGate("read-and-change", {})).gate).toMatchObject({
        ok: false,
        cause: "missing-expect",
      });
    });

    it("hands back Cloudflare's 403 for a token without the permission, which the preview names", async () => {
      const { sender, recorded, read } = await checkThenGate("missing-permission-403");
      expect(read).toEqual({
        outcome: "answered",
        status: 403,
        kept: {},
        error: "Authentication error (code 10000)",
      });
      expect(sender.sent).toEqual(recorded);
      expect(definition.preview(parameters)[0]).toContain(
        "Zone · DNS · Edit, on zone `acme.example` only",
      );
    });

    it("without a reading, previews the change on the one zone", () => {
      expect(definition.preview(parameters)).toEqual([
        "Reads the A record `www.acme.example` in zone `acme.example` on Cloudflare. It needs a Cloudflare API token with Zone · DNS · Edit, on zone `acme.example` only.",
        "Sets the content of the A record `www.acme.example` to `192.0.2.20`.",
      ]);
      expect(definition.targets(parameters)).toEqual([
        { service: "cloudflare", kind: "DNS record", name: "A www.acme.example" },
      ]);
    });

    it("builds a check with a fixed-key query that runs without the dialog, and an admin call", () => {
      expect(routesOf(definition)).toMatchObject([
        {
          step: 1,
          kind: "call",
          service: "cloudflare",
          method: "GET",
          risk: "routine",
          path: "/zones/{zoneId}/dns_records?type={type}&name.exact={name}",
          body: [],
        },
        {
          step: 2,
          kind: "call",
          method: "PATCH",
          risk: "admin",
          path: "/zones/{zoneId}/dns_records/{recordId}",
          body: [{ name: "content", kind: "string" }],
        },
      ]);
    });

    it("gives a numbered manual guide on the zone's DNS records page", () => {
      const guide = manualGuideFor(
        "cloudflare.set-dns-record@1",
        parameters,
        "Point www.acme.example at the new server",
      );
      expect(guide).toBe(
        [
          "`Point www.acme.example at the new server`",
          "",
          "Do these steps in order, signed in with your own account:",
          "1. Open https://dash.cloudflare.com/0123456789abcdef0123456789abcdef/acme.example/dns/records",
          "2. Find the `A` record named `www.acme.example` and read its **Content**.",
          "3. If there is no such record, stop: this guide changes a record, it doesn't add one.",
          "4. Open https://dash.cloudflare.com/0123456789abcdef0123456789abcdef/acme.example/dns/records",
          "5. Click **Edit** on the `A` record named `www.acme.example`.",
          "6. Set its content to `192.0.2.20` and leave the other fields as they are.",
          "7. Click **Save**.",
          "",
        ].join("\n"),
      );
    });

    it.each([
      { name: "www.acme.example&type=MX" },
      { name: "www.acme.example=x" },
      { content: "192.0.2.20/24" },
      { type: "a" },
      { zoneId: "../x" },
      { recordId: "0123" },
      { zone: "acme.example/../x" },
      { path: "x" },
    ])("refuses %o", (changed) => {
      expect(parse(definition.parameters, { ...parameters, ...changed }).ok).toBe(false);
    });
  });
});
