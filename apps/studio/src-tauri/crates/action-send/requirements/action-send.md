# studio.src-tauri.crates.action-send.action-send

- Status: draft
- Since: unreleased
- Source: HAL-17525, HAL-18084 (Julian's and Liam's reviews), HAL-17530 (plan, Liam's conditions on HAL-20239), HAL-18085, HAL-17563 (Liam's condition 3 on HAL-21185), HAL-21212 (plan D1 and D2, Liam's conditions on HAL-22378), HAL-20267; architecture note on HAL-17491 (1.2, 2.4, 3, 4.2, 6.4), `docs/adr/2026-11-24-action-sender.md`

When the shell sends a step of a user-only action stepper, it shall take the method, the path, the body's fields and the fields to keep only from its compiled route list, and shall refuse before any network call a step that isn't on the list (`not-in-catalog`), and a placeholder or body field that is missing, extra, of the wrong kind, doesn't match its pattern, is empty, `.` or `..`, or holds `/`, `\`, `?`, `#` or `%` (`bad-value`). It shall also refuse as `bad-value` any placeholder or text body field that holds a control character (C0, DEL or C1) or a character that changes the text's direction (U+200E, U+200F, U+202A–U+202E, U+2066–U+2069), whatever the route's pattern allows. It shall fill each path placeholder as one percent-encoded path segment under the service's fixed origin and base path from the shell's own code (`https://api.github.com` for `github`, `https://api.cloudflare.com/client/v4` for `cloudflare`), never one from the list or the page. A route's query shall have only fixed keys from the list, each filled with one placeholder's form-encoded value, and the shell shall refuse as `bad-value` a query value that holds `&` or `=`. It shall send with the token of the account signed in to the service, read from the keychain under `action__<service>__<account>`, refuse as `signed-out` when there is none or it has expired, follow no redirect, and hand back only the status, the route's kept fields that hold plain values, and for a failed status the service's message (for `cloudflare`, each of the answer's `errors` as its message and code), capped at 300 characters, with the token, key shapes and long random-looking words removed. For `cloudflare`, the kept fields shall come from the answer's `result`; when `result` is a list, from its one item plus `total_count` from `result_info`, and when it holds more than one item or `total_count` is above 1, the shell shall keep nothing and, for a `GET` step, mark the answer `unusable: "more-than-one"` with no error text, while any other step, whose write has already happened, still succeeds. The token shall never appear in a result, an error, a dialog or a log line. An `admin` step shall be sent only after the user confirms it in the shell's native dialog, which shows the account, the method, the address the shell built and the body. Closing that dialog sends nothing (`cancelled`). An `irreversible` step, and any step with a `secret-input` field, shall be sent only after the user answers the shell's own window with text fields, which shows the same and has no script, no command and no address the typed values pass through. For an `irreversible` step the user types the target's name, which the shell fills from the route's `target` template and the checked values, and a name that isn't exactly that sends nothing (`cancelled`). Each `secret-input` value is typed into a masked field and shall go only into the call's body: never into the result, a kept field, error text, a log line or the page. Closing that window, Cancel, or an empty secret sends nothing (`cancelled`). The route list shall load only when every route in it can be checked, and an `irreversible` call route shall carry a `target` over its own placeholders and text body fields, which no other route has; a text body field in the target is filled with the value the page sent, after its pattern and character checks.

The route list shall refuse a call whose path placeholder has the same name as a text body field, since the page sends the two values apart; a constant, number or secret body field may share it. A `GET` route may have a `find`: 1 to 4 top-level field names, each with a constant text (1 to 100 characters, no `{`, `}` or hidden character), a whole number or a boolean, and the list shall refuse any other `find`, or one on a route that isn't a `GET`. For such a route the shell shall keep its fields from the first object of the answer's list (an envelope's `result` list) whose top-level fields all equal those values, as `findListItem` in `@halonicjs/action-steppers` does, on the same cases (`packages/core/action-steppers/src/golden/check-find-cases.json`), and keep nothing when the answer isn't a list or no item matches.

When a `GET` step's route keeps fields and its `2xx` answer's body isn't JSON (its content type doesn't say `json`, or the body doesn't parse), the shell shall keep nothing and mark the answer `unusable: "unreadable"` with no error text, while any other step, whose write has already happened, still succeeds.

## Examples

- Given a body value `beta` followed by U+202E,
  when the page sends an `admin` step,
  then the shell refuses it as `bad-value` before the native dialog.

- Given the route `/repos/{owner}/{repo}/actions/runs/{runId}/approve` and the repo `../../user`,
  when the page sends the step,
  then the shell refuses it as `bad-value` and makes no call.
- Given the route `/zones/{zone_id}/dns_records?type={type}&name.exact={name}` and the name `www.acme.example&type=MX`,
  when the page sends the step,
  then the shell refuses it as `bad-value` and makes no call.
- Given a Cloudflare list answer with two records,
  when a `GET` step is sent,
  then the result keeps nothing, is marked `unusable: "more-than-one"` and has no error text.
- Given a Cloudflare list answer with two records,
  when a `PATCH` step is sent,
  then the result keeps nothing and is not marked unusable.
- Given a service behind a proxy that answers `200` with an HTML page,
  when a `GET` step that keeps fields is sent,
  then the result keeps nothing, is marked `unusable: "unreadable"` and has no error text;
  when a `POST` step that keeps fields is sent, it keeps nothing and is not marked unusable.
- Given a step the list doesn't have,
  when the page sends it,
  then the shell refuses it as `not-in-catalog` and makes no call.
- Given a service that answers `302` to another host,
  when the step is sent,
  then the shell makes one call, and hands back the status with no kept fields and no address.
- Given a service that echoes the token in its error message,
  when the step fails,
  then neither the result nor the shell's log holds the token.
- Given an `admin` step,
  when the user closes the native dialog,
  then nothing is sent and the result is `cancelled`.
- Given the `irreversible` step `DELETE /repos/{owner}/{repo}` with the target `{owner}/{repo}` and the values `acme` and `app`,
  when the user types `acme/ap`,
  then nothing is sent and the result is `cancelled`.
- Given the `irreversible` step `POST /orgs/{owner}/repos` with the target `{owner}/{name}`, the placeholder `acme` and the text body field `name` set to `new-app`,
  when the user types `acme` or `acme/other`,
  then nothing is sent; when they type `acme/new-app`, the call is sent.
- Given a step with a `secret-input` field and a service that echoes the typed value in its message,
  when the step fails,
  then neither the result nor the shell's log holds the value.
- Given a route over `/repos/{owner}/{repo}/…` with a text body field `repo`,
  when the route list loads,
  then it is refused; with `repo` as a constant, it loads.
- Given a `GET` of a repository's rulesets with the `find` `{ "name": "main", "target": "branch" }`,
  when GitHub answers a list where the second ruleset is `main` on branches,
  then the shell keeps that ruleset's fields; when none is, it keeps nothing.
