import { runSuitesInWorkerd } from "@halonicjs/target-cloudflare-testing";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { cloudSignInPortsOf } from "./cloud-sign-in-config.ts";
import { ConfigurationError } from "./env.ts";
import { goldenCloudSignInEnv } from "./test/cloud-sign-in-env.ts";

verifies("runtime.cloud-sign-in-config", () => {
  describe("cloudSignInPortsOf", () => {
    it("gives no ports when the deployment isn't sold through Cloud, the product alone included", async () => {
      expect(await cloudSignInPortsOf({})).toBeUndefined();
      expect(await cloudSignInPortsOf({ HALONIC_CLOUD_PRODUCT: "prod_1" })).toBeUndefined();
    });

    it("gives the ports for the sign-in origin and product", async () => {
      const ports = await cloudSignInPortsOf(await goldenCloudSignInEnv());

      expect(ports).toMatchObject({
        signInOrigin: "https://signin.acme.example",
        product: "prod_acmeAAAAAAAAAAAAAAAA",
      });
    });

    it("names the missing variables, never a value", async () => {
      const { HALONIC_CLOUD_DEPLOYMENT_KEY: key, ...env } = await goldenCloudSignInEnv();
      const error = await cloudSignInPortsOf({ HALONIC_CLOUD_DEPLOYMENT_KEY: key }).catch(
        (thrown: unknown) => thrown,
      );

      expect(error).toBeInstanceOf(ConfigurationError);
      expect((error as ConfigurationError).missing).toEqual([
        "HALONIC_CLOUD_SIGN_IN_ORIGIN",
        "HALONIC_CLOUD_PRODUCT",
        "HALONIC_CLOUD_DEPLOYMENT_KEY_ID",
      ]);
      expect((error as Error).message).not.toContain(key);
      await expect(cloudSignInPortsOf(env)).rejects.toMatchObject({
        missing: ["HALONIC_CLOUD_DEPLOYMENT_KEY"],
      });
    });

    it("refuses a key it can't read and an origin that isn't https", async () => {
      const env = await goldenCloudSignInEnv();

      await expect(
        cloudSignInPortsOf({ ...env, HALONIC_CLOUD_DEPLOYMENT_KEY: "not a key" }),
      ).rejects.toMatchObject({
        missing: ["HALONIC_CLOUD_DEPLOYMENT_KEY_ID", "HALONIC_CLOUD_DEPLOYMENT_KEY"],
      });
      await expect(
        cloudSignInPortsOf({ ...env, HALONIC_CLOUD_SIGN_IN_ORIGIN: "http://signin.acme.example" }),
      ).rejects.toMatchObject({ missing: ["HALONIC_CLOUD_SIGN_IN_ORIGIN"] });
    });
  });
});

// The wired ports inside workerd: its `Request` takes their options, and a sign-in gets a session.
await runSuitesInWorkerd([new URL("./test/cloud-sign-in.spec.ts", import.meta.url)], {
  wrap: (register) => verifies("runtime.cloud-sign-in-config", register),
});
