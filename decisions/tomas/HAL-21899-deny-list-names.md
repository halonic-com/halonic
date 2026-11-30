# Decision: row C5's deny list takes each tool's config, wrapper, flag, shell and loader variables

- Approval: Liam decided the names on HAL-21926; Liam approves this note by signing it
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:N1yvhihicghQhHl/SVu1CtF71aLuMzYYD1wd7npsok2rn+RxxX0cBYFEQE8y1C8BMHLQxOiFTu8ToM2NS5TWDw==
- Task: HAL-21899

## What changes

`deniedVariables` gains names, and the deny list's sentence in
`action-catalog.paperclip-bind-variable` lists them:

- exact: `GNUPGHOME`, `TMP`, `TEMP`, `RUSTC`, `RUSTDOC`, `RUSTUP_TOOLCHAIN`, `GOTOOLCHAIN`,
  `GOSUMDB`, `GONOSUMDB`, `GOINSECURE`, `GONOPROXY`, `GOPRIVATE`, `GOENV`, `GOPATH`, `GOROOT`,
  `CC`, `CXX`, `SHELL`, `SHELLOPTS`, `BASHOPTS`, `PS4`, `PROMPT_COMMAND`, `PAGER`, `MANPAGER`,
  `PERL5LIB`, `PERLLIB`, `RUBYLIB`, `CLASSPATH`, `ANTHROPIC_CUSTOM_HEADERS`
- prefixes: `CARGO_BUILD_`, `OPENCODE_`, `XDG_`, `CLAUDE_CODE_USE_`
- suffixes: `TMPDIR`, `_PATH`, `_API_BASE`, `_WRAPPER`, `_ASKPASS`, `FLAGS`

One example of that requirement now names `PAPERCLIP_API_KEY` and `OPENCODE_API_KEY` beside
`GIT_TOKEN`. `action-catalog.denied-variable-check` gains one example: `OPENCODE_CONFIG_CONTENT`,
`AZURE_API_BASE`, `RUSTC_WRAPPER` and `RUSTFLAGS` are denied.

## Why

Since HAL-21261, bind-secret's variable must also end like a key, which closes these names on the
stepper. A hire's `adapterConfig.env` and a join's variables have no such allow-list: they are
plain values the requester writes, so the Inbox reads only the deny list
(`isDeniedVariable`). There these names still passed, and each one's value alone changes what an
agent runs or where it connects. The list walks each tool's whole variable family and the
variables in each harness's `requirements/environment.md`.

Prefixes that would also catch a real key name stay out: `CLAUDE_CODE_` (`CLAUDE_CODE_OAUTH_TOKEN`),
`CODEX_` (`CODEX_API_KEY`), `CARGO_` (`CARGO_REGISTRY_TOKEN`), `GO` (`GOOGLE_API_KEY`) and `YARN_`
(`YARN_NPM_AUTH_TOKEN`). `OPENCODE_` also refuses binding a secret as `OPENCODE_API_KEY`, and
`FLAGS` refuses a name like `FEATURE_FLAGS`; both are accepted for a secrets binding.

## What doesn't change

No name leaves the deny list, and the allow-list of key endings stays. No test is weakened: the
golden names only grow. Each prefix now has a golden name that ends like a key (such as
`LD_AUDIT_TOKEN`), so the test that `isDeniedVariable` agrees with the stepper's pattern still
reaches the pattern's deny lookaheads. Both requirements are still unreleased.

## Covers

- action-catalog.paperclip-bind-variable
- action-catalog.denied-variable-check
