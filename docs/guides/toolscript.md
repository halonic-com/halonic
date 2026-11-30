# ToolScript

A ToolScript is one small TypeScript file, `<name>.tool.ts`, that does a job by
calling capabilities. A person can run it as a guided action, and an agent can
call it as a tool. This guide covers the profile, the header, the audiences,
the guide the UI shows and how to test a script. The examples are in
`examples/acme/tools/`.

## The profile

A ToolScript is plain TypeScript with a few rules, checked before it runs:

- No `eval`, no `Function`, no dynamic `import`, no network or file access of
  its own. A script reaches the outside only through `ctx`.
- It exports a `header` and an `async function run(ctx)`.
- It imports only types from `@halonicjs/toolscript`.

`halonic toolscript check <file>` prints each broken rule with its line and
column and exits with 1:

```
pnpm exec node apps/cli/bin/halonic.js toolscript check examples/acme/tools/bad-eval.tool.ts
P4: eval is not allowed in a ToolScript
```

A script that follows the profile prints a ✓ line and exits with 0.

## The header

The `header` is a constant object. The guide, the UI and the checks read it
without running the script. Its fields:

| Field | Meaning |
| --- | --- |
| `format`, `id`, `version` | `halonic.toolscript/1`, a unique id such as `acme.sync-release-variables`, and a whole number |
| `audience` | `user` or `agent` |
| `title`, `summary` | What a person reads in a list |
| `risk` | `routine`, `admin` or higher; never lower than the riskiest capability in `uses` |
| `inputs` | Each input's type, limits and description |
| `uses` | The capabilities the script calls, such as `acme.set-variable@1` |
| `touches` | What each capability changes, written with `{input.name}` |
| `guide` | `intro` and `perStep` wording for the manual guide |
| `tool` | For an agent script: the tool's `name` and `description` |
| `examples` | Inputs with the calls the script must make, used by `test` |

The risk of each capability comes from the shipped catalog. For capabilities
that aren't in it, such as the made-up `acme.*` ones, pass a file with
`--registry <file>` (see `examples/acme/tools/registry.json`).

## The audiences

- **User script.** A person starts it from the UI and has `UserContext`. It can
  use secret inputs and any capability its `risk` allows.
- **Agent script.** An agent calls it as a tool and has `AgentContext`. It
  needs a `tool` entry and can't name a capability reserved for people.

## The guide and the UI

`halonic toolscript guide <file>` prints the manual guide made from the header
alone: the title, the intro, the risk, the inputs to have ready, and one
numbered step for each capability in `uses` or each block in `steps`. A secret
input is named and never given a value. The UI shows the same guide, so a
person can do the job by hand.

## Build

`halonic toolscript build <file> [--out <file>]` checks the script and writes
an artifact as JSON: the header, the code with types removed, a hash of the
source and of the code, and the profile version. It prints the code hash. When
the check fails it writes nothing and exits with 1.

## Testing

`halonic toolscript test <file>` is a dry run. It runs each header example in
an isolate with capabilities that only write down their arguments, lists the
calls in order and compares them with the example's `calls`. A secret shows as
`<secret>`. It prints "Nothing was sent." and exits with 0 when every example
matches. It exits with 1 when one differs, a run stops, or the header has no
examples.
