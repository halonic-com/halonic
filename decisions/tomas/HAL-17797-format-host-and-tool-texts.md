# Decision: no IPv6 cloud metadata address in a private setting, and stricter tool names and texts

- Task: HAL-17797
- Approval: Liam asked for these requirement changes in his review of this pull request on HAL-17797;
  a team decision with no board card (HAL-2282 rule); Liam signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:4ql2yvBqUviPhZDyS1F+gdRMPN31ktjBF5r8PS/yP+1PiqBGpFiWRcH5nXH7rClLBzHF3CEQX0bBGm3myx/vBQ==

## What changes

`format.integration-host-class`: a `private` setting no longer takes the cloud metadata addresses
inside `fc00::/7` that `http-kit`'s address table classes as `metadata` (AWS's `fd00:ec2::254`,
Google Cloud's `fd20:ce::254` and Oracle Cloud's `fd00:c1::a9fe:a9fe`). Every class now refuses
them, as it already refuses `169.254.169.254`. The example for addresses in no class lists them.

`format.plugin-checks`: a tool name must be 1 to 64 letters, digits, `_` or `-` (code `tool-name`);
a name whose only fault is a space still gets `tool-name-space` with its one-word suggestion. A
tool's description and argument texts refuse control, invisible and text-direction characters.
Two examples are added for these.

Both requirements only get stricter. No test was weakened, skipped or removed.

## Why

A metadata service serves a cloud machine's credentials, so it is never the user's private
network; the kit and the Node transport already refuse it, and the format now agrees. A tool's
name, description and argument texts are shown in the trust sheet and read by the model, so a
hidden character there could make the user approve something other than what the model reads.
The name rule is the one model APIs accept for tool names.

## Covers

- format.integration-host-class
- format.plugin-checks
