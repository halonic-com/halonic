import { routesOf } from "@halonicjs/action-steppers";
import { parse } from "@halonicjs/schema-kit";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { manualGuideFor } from "../guide.test-helper.ts";
import { addressesOffOrigin, guidedAddresses, secretFields } from "../guided-test-support.ts";
import { definition } from "./add-email-route.ts";

const accountId = "0123456789abcdef0123456789abcdef";
const parameters = {
  accountId,
  zone: "acme.example",
  local: "hello",
  destinationUser: "ops",
  destinationDomain: "acme-mail.example",
};

verifies("action-catalog.cloudflare-add-email-route", () => {
  describe("cloudflare.add-email-route@1", () => {
    it("has only guided steps, on https pages of the Cloudflare dashboard", () => {
      for (const step of definition.steps) {
        expect(step.kind).toBe("guided");
      }
      const addresses = guidedAddresses(definition, parameters);
      expect(addresses).not.toEqual([]);
      expect(addressesOffOrigin(addresses, ["dash.cloudflare.com"])).toEqual([]);
      expect(routesOf(definition)).toMatchObject([
        {
          step: 1,
          kind: "guided",
          service: "cloudflare",
          address: "https://dash.cloudflare.com/{accountId}/{zone}/email/routing/routes",
        },
      ]);
    });

    it("has no result or input that could hold a secret", () => {
      expect(secretFields(definition)).toEqual([]);
    });

    it("previews the whole route in one sentence and says Halonic can't check it", () => {
      expect(definition.preview(parameters)).toEqual([
        "Opens Email Routing for acme.example in Cloudflare, where you forward `hello@acme.example` to `ops@acme-mail.example` by hand. Halonic can't check it.",
      ]);
      expect(definition.targets(parameters)).toEqual([
        { service: "cloudflare", kind: "email route", name: "hello@acme.example" },
      ]);
    });

    it("gives a numbered manual guide on the zone's Email Routing page", () => {
      const guide = manualGuideFor(
        "cloudflare.add-email-route@1",
        parameters,
        "Forward hello@acme.example",
      );
      expect(guide).toBe(
        [
          "`Forward hello@acme.example`",
          "",
          "Do these steps in order, signed in with your own account:",
          `1. Open https://dash.cloudflare.com/${accountId}/acme.example/email/routing/routes`,
          "2. Sign in to Cloudflare if the page asks.",
          "3. Open the **Destination addresses** tab and check that `ops`@`acme-mail.example` is listed as **Verified**. If it isn't listed, click **Add destination address** and add it: Cloudflare forwards nothing to it until its owner clicks the link Cloudflare emails them.",
          "4. Open the **Routing rules** tab and, under **Custom addresses**, click **Create address**.",
          "5. Set **Custom address** to `hello`.",
          "6. Set **Action** to **Send to an email** and **Destination** to `ops`@`acme-mail.example`.",
          "7. Click **Save**, then check that the rule for `hello` is listed as **Active**.",
          "",
        ].join("\n"),
      );
    });

    it.each([
      { local: "hello@acme.example" },
      { destinationUser: "Ops" },
      { destinationDomain: "acme-mail.example/x" },
      { accountId: "../x" },
      { zone: "acme.example?x=1" },
      { path: "x" },
    ])("refuses %o", (changed) => {
      expect(parse(definition.parameters, { ...parameters, ...changed }).ok).toBe(false);
    });
  });
});
