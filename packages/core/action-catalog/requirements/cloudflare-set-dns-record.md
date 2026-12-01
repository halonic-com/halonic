# action-catalog.cloudflare-set-dns-record

- Status: active
- Since: unreleased
- Source: stream HAL-17488 (user-only action steppers); plan on HAL-17530 (decision 3, PR 11c), approved on HAL-20239; task HAL-20737

When a request names `cloudflare.set-dns-record@1` with a Cloudflare `zoneId` and `recordId`, a record `type` and full `name`, and the new `content`, the action-catalog package shall offer a `check` step that reads `GET /zones/{zoneId}/dns_records?type={type}&name.exact={name}` and keeps the one record's `id`, `type`, `name` and `content` and Cloudflare's `total_count`, that requires the request's `expect` to name `content`, exactly one record, that record's `id` to be the `recordId` and its `type` and `name` to be the request's, then a `call` step of risk `admin` that sends `PATCH /zones/{zoneId}/dns_records/{recordId}` with `content` as its only body field, preview the change as today's content next to the new one when the check has read it, name the token permission Zone · DNS · Edit on that zone only in the preview, and give a manual guide that is a numbered list holding `https://dash.cloudflare.com/{accountId}/{zone}/dns/records`.

## Examples

- Given the recorded read of the `A` record `www.acme.example` with content `192.0.2.10`,
  when the check runs through the fake sender and the change is sent with `192.0.2.20`,
  then the preview reads "Content of the A record `www.acme.example` today: `192.0.2.10`. After: `192.0.2.20`." and the change sends only `content`.
- Given a request whose `expect` holds content `192.0.2.10` while the check reads another content, or no record,
  when the gate is asked whether the change may run,
  then the stepper stops with "This changed since the request" before the change is sent.
- Given a recorded read whose one record has another `name`, or a read that finds two records,
  when the gate is asked whether the change may run,
  then the stepper stops before the change is sent.
- Given a recorded 403 for a token without the permission,
  when the check runs through the fake sender,
  then Cloudflare's error and code come back, nothing is kept, and the preview names Zone · DNS · Edit.
- Given a `name` holding `&` or `=`, or `content` holding `/`,
  when the parameters are parsed,
  then they are refused.
