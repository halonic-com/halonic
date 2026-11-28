# @halonicjs/action-steppers

Pure code for user-only action steppers: the `halonic.stepper-request/1` format, `validateStepperRequest`, the manual guide, strict
parameters and the user's requester policy. No IO and no timers. The design is the steppers architecture note
(HAL-17491) and the ADR `docs/adr/2026-11-24-action-sender.md`.

- **Layer:** core
- **Owner:** owen
- **Public API:** `@halonicjs/action-steppers`

## Example

```ts
const checked = validateStepperRequest(documentBody, catalog);
if (!checked.ok) return showReasons(checked.error); // each reason names its block
showPreview(checked.value.touches, checked.value.risk);
cardBody = renderManualGuide(checked.value, catalog); // the same request as numbered steps to do by hand
```

Every API step carries a `manual: { url, instructions }` form, so the manual guide can always say how to do it on the
service's own page; `manualFormProblems` lets the catalog's tests check each definition. The guide goes into a Markdown
card, so every text the requester chose is shown as one code span with line breaks turned into spaces: it can't add a
step of its own, show a link or load an image. A `browser` block's address can't hold `[ ] ( ) ! < >` or a backtick, and a value filled into
a catalog page's address is percent-encoded, those included, so an `Open` line can't do it either.

An `operation` step names one of the sender's own operations (`ActionOperation` in `core/ports`, today
`paperclip.set-secret`) instead of a method and a path: its route holds the operation's own placeholders and secret
field, and keeps nothing. `routesOf` checks that its definition is `admin`, that its service is the operation's own and
that the definition's parameters are exactly the operation's placeholders, none of them optional (requirement
`action-steppers.operation-step`).

A `call` step is one request with a method and a path, and a `check` is a `GET` that runs without the native dialog;
`routesOf` gives each API step the route the shell's list holds, and `planResume` says which steps run again when a
stopped request is opened. A `script` step is a `{ kind: "script", ref }` placeholder until scripts run in Studio
(ToolScript ADR HAL-17560, HAL-17571).
