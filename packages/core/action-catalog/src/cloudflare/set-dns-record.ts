import { type StepperDefinition, strictParameters } from "@halonicjs/action-steppers";
import { cloudflareId, cloudflareRecordName, cloudflareZone } from "../cloudflare-parameters.ts";

type Parameters = Record<string, string | number>;

// Cloudflare's own page for the zone's records; the manual guide sends the user there.
const recordsPage = "https://dash.cloudflare.com/{accountId}/{zone}/dns/records";

/**
 * Changes the content of one DNS record that already exists (plan on
 * HAL-17530, decision 3; inventory row 4). The check lists the zone's records
 * of one type by exact name; the shell keeps the one record's fields and
 * Cloudflare's `total_count`, and keeps nothing for more than one. It stops
 * unless there is exactly one, it is the `recordId` the change sends, and its
 * content is the one the request's `expect` saw, so a record that changed or
 * vanished since the request stops the stepper. The `PATCH` sends only
 * `content`, which leaves the record's type, name, TTL and proxy as they are.
 * Adding a record is a separate definition (`add-dns-record`, not yet built).
 * The token needs Zone · DNS · Edit on this one zone. Nothing binds `zone`
 * to `zoneId`: `zone` only names the zone in the preview and the manual
 * guide's address, and the calls use `zoneId` alone.
 */
export const definition: StepperDefinition<Parameters> = {
  id: "cloudflare.set-dns-record",
  version: 1,
  service: "cloudflare",
  title: "Change a DNS record",
  summary: "Changes the content of one DNS record in a Cloudflare zone.",
  // It changes where a name points, which the same stepper can change back.
  risk: "admin",
  parameters: strictParameters({
    accountId: cloudflareId,
    zone: cloudflareZone,
    zoneId: cloudflareId,
    recordId: cloudflareId,
    // Upper-case letters only: a choice becomes a group, which the shell's patterns can't read.
    type: { kind: "text", pattern: /^[A-Z]{1,5}$/ },
    name: cloudflareRecordName,
    // An IPv4 address, a host name or a short text value with no space. A parameter is one path
    // segment, so it can't hold `/`, `:`, `@` or a space: no IPv6 address or spaced TXT value yet.
    content: { kind: "text", pattern: /^[A-Za-z0-9._;=+-]{1,255}$/ },
  }),
  steps: [
    {
      kind: "check",
      path: "/zones/{zoneId}/dns_records?type={type}&name.exact={name}",
      keep: ["id", "type", "name", "content", "total_count"],
      requires: [
        {
          name: "total_count",
          equals: 1,
          reason: "Cloudflare has no record of this type and name in the zone to change.",
        },
        {
          name: "id",
          equalsParameter: "recordId",
          reason: "Cloudflare's record of this type and name isn't the one this request changes.",
        },
        // The query already filters by both; these bind what was kept to the request too.
        {
          name: "type",
          equalsParameter: "type",
          reason: "Cloudflare's record isn't of the type this request changes.",
        },
        {
          name: "name",
          equalsParameter: "name",
          reason: "Cloudflare's record doesn't have the name this request changes.",
        },
      ],
      requiredExpect: ["content"],
      manual: {
        url: recordsPage,
        instructions: [
          "Find the {type} record named {name} and read its **Content**.",
          "If there is no such record, stop: this guide changes a record, it doesn't add one.",
        ],
      },
    },
    {
      kind: "call",
      method: "PATCH",
      path: "/zones/{zoneId}/dns_records/{recordId}",
      body: [{ name: "content", kind: "parameter" }],
      keep: ["id", "content"],
      manual: {
        url: recordsPage,
        instructions: [
          "Click **Edit** on the {type} record named {name}.",
          "Set its content to {content} and leave the other fields as they are.",
          "Click **Save**.",
        ],
      },
    },
  ],
  targets: (parameters) => [
    {
      service: "cloudflare",
      kind: "DNS record",
      name: `${parameters["type"]} ${parameters["name"]}`,
    },
  ],
  preview: (parameters, current) => {
    const record = `the ${parameters["type"]} record \`${parameters["name"]}\``;
    const after = `\`${parameters["content"]}\``;
    const today = current?.["content"];
    return [
      `Reads ${record} in zone \`${parameters["zone"]}\` on Cloudflare. It needs a Cloudflare API token with Zone · DNS · Edit, on zone \`${parameters["zone"]}\` only.`,
      typeof today === "string"
        ? `Content of ${record} today: \`${today}\`. After: ${after}.`
        : `Sets the content of ${record} to ${after}.`,
    ];
  },
};
