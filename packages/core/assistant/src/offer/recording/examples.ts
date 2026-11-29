/*
 * Copied from halonic-com/integrations at d04a951713eedbccef3b6ce1a3a0fa7b4722eebe,
 * `tooling/record/src/scrub/fakes.ts`: `isExampleEmail` and `isExamplePhone`,
 * unchanged. The rest of that file makes stand-ins, which the offer scan
 * doesn't. The recorder keeps these values, and the offer scan lets them
 * through: change both.
 */

/** True for addresses on the domains reserved for examples, which are never personal. */
export function isExampleEmail(address: string): boolean {
  const domain = address.slice(address.lastIndexOf("@") + 1).toLowerCase();
  const reserved = ["example.com", "example.org", "example.net", "example"];
  return reserved.some((name) => domain === name || domain.endsWith(`.${name}`));
}

/** True for numbers in the reserved drama range our phone stand-ins use. */
export function isExamplePhone(number: string): boolean {
  return number.replace(/\D/g, "").startsWith("447700900");
}
