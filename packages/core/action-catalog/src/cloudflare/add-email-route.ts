import {
  type StepperDefinition,
  strictParameters,
  type TextParameter,
} from "@halonicjs/action-steppers";
import { cloudflareId, cloudflareZone } from "../cloudflare-parameters.ts";

type Parameters = Record<string, string | number>;

// The part of an address before the `@`. A parameter is one path segment and can't hold an
// `@`, so the destination comes as its two parts: this and a domain.
const localPart: TextParameter = { kind: "text", pattern: /^[a-z0-9._+-]{1,64}$/ };

/**
 * Forwards one address of a zone to a destination address with Cloudflare
 * Email Routing (plan on HAL-17530, decision 4), guided only. The plan's
 * check of the destination can't run: Cloudflare lists destinations only
 * as a whole list, which the shell refuses when it holds more than one
 * (HAL-20267), and an agent seldom knows a destination's id. The rule's API
 * body nests the address inside `matchers` and `actions` lists, which the
 * shell's flat body fields can't send yet. So the user checks the destination
 * is verified and makes the rule on the dashboard. Adding a destination stays
 * by hand in any case, since Cloudflare emails a link its owner must click.
 * Source: https://developers.cloudflare.com/email-routing/setup/email-routing-addresses/
 */
export const definition: StepperDefinition<Parameters> = {
  id: "cloudflare.add-email-route",
  version: 1,
  service: "cloudflare",
  title: "Forward an email address",
  summary: "Forwards one address of your domain to another address, with Cloudflare Email Routing.",
  // Mail to the address goes somewhere new; the rule can be removed again.
  risk: "admin",
  parameters: strictParameters({
    accountId: cloudflareId,
    zone: cloudflareZone,
    // The custom address before the `@`, such as `hello` for hello@acme.example.
    local: localPart,
    destinationUser: localPart,
    destinationDomain: cloudflareZone,
  }),
  steps: [
    {
      kind: "guided",
      address: "https://dash.cloudflare.com/{accountId}/{zone}/email/routing/routes",
      instructions: [
        "Sign in to Cloudflare if the page asks.",
        "Open the **Destination addresses** tab and check that {destinationUser}@{destinationDomain} is listed as **Verified**. If it isn't listed, click **Add destination address** and add it: Cloudflare forwards nothing to it until its owner clicks the link Cloudflare emails them.",
        "Open the **Routing rules** tab and, under **Custom addresses**, click **Create address**.",
        "Set **Custom address** to {local}.",
        "Set **Action** to **Send to an email** and **Destination** to {destinationUser}@{destinationDomain}.",
        "Click **Save**, then check that the rule for {local} is listed as **Active**.",
      ],
      // From the public docs; nobody has walked it on the live page yet.
      checkedOn: "2026-11-30",
    },
  ],
  targets: (parameters) => [
    {
      service: "cloudflare",
      kind: "email route",
      name: `${parameters["local"]}@${parameters["zone"]}`,
    },
  ],
  preview: (parameters) => {
    const from = `\`${parameters["local"]}@${parameters["zone"]}\``;
    const to = `\`${parameters["destinationUser"]}@${parameters["destinationDomain"]}\``;
    return [
      `Opens Email Routing for ${parameters["zone"]} in Cloudflare, where you forward ${from} to ${to} by hand. Halonic can't check it.`,
    ];
  },
};
