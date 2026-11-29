import { encodeBase64url } from "@halonicjs/std";

/** A generated key pair; the test libraries don't name WebCrypto's type. */
interface KeyPair {
  readonly publicKey: CryptoKey;
  readonly privateKey: CryptoKey;
}

/**
 * A Worker `env` with every Cloud sign-in variable, its deployment key freshly generated; the
 * public half comes along so a fake Cloud can check the signatures.
 */
export async function goldenCloudSignInEnv() {
  const keys = (await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"])) as KeyPair;
  const pkcs8 = await crypto.subtle.exportKey("pkcs8", keys.privateKey);
  return {
    HALONIC_CLOUD_SIGN_IN_ORIGIN: "https://signin.acme.example",
    HALONIC_CLOUD_PRODUCT: "prod_acmeAAAAAAAAAAAAAAAA",
    HALONIC_CLOUD_DEPLOYMENT_KEY_ID: "dk1",
    HALONIC_CLOUD_DEPLOYMENT_KEY: encodeBase64url(new Uint8Array(pkcs8 as ArrayBuffer)),
    publicKey: keys.publicKey,
  };
}
