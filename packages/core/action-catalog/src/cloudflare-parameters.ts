import type { TextParameter } from "@halonicjs/action-steppers";

// Shared by the Cloudflare definitions. It sits next to src/cloudflare/, not
// in it, because every file in a service folder is a definition. A pattern a
// route uses must be one the shell can check (`action-send`'s `pattern.rs`):
// no groups, so these are a little looser than Cloudflare's own rules.

/** A Cloudflare account, zone, record or destination id: 32 lower-case hex characters. */
export const cloudflareId: TextParameter = { kind: "text", pattern: /^[0-9a-f]{32}$/ };

/**
 * A zone's domain, such as `acme.example`: a first label, a dot, then
 * labels and dots, ending in a letter or digit. It can't hold `/`, `?` or
 * `#`, so it fills one path segment of a dashboard address.
 */
export const cloudflareZone: TextParameter = {
  kind: "text",
  pattern: /^[a-z0-9-]{1,63}\.[a-z0-9.-]{0,189}[a-z0-9]$/,
};

/**
 * A DNS record's full name, such as `www.acme.example` or
 * `_dmarc.acme.example`. A list query sends it as `name.exact`, so it holds
 * no `&` or `=` (the shell refuses those in a query value too).
 */
export const cloudflareRecordName: TextParameter = {
  kind: "text",
  pattern: /^[a-z0-9_-]{1,63}\.[a-z0-9._-]{0,189}[a-z0-9]$/,
};
