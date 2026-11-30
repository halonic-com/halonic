# Decision: row C5's deny list takes build tools, bash functions, config files, arguments and mirrors

- Approval: Liam decided the names on HAL-21945; Liam approves this note by signing it
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:pA/cvOFWoOb/Q8vh7GZomD2T5M+fgN0PriJ10JQYHs+hB2ccsl0L74uh/0dqNZRlILBV7lGstrQFd3nMtKb+Dg==
- Task: HAL-21935

## What changes

`deniedVariables` gains names, and the deny list's sentence in
`action-catalog.paperclip-bind-variable` lists them:

- exact: `GOAUTH`, `GOCACHEPROG`, `AR`, `LD`, `CPP`, `FC`, `GCCGO`, `RANLIB`, `MAKE`,
  `PKG_CONFIG`, `HOST_CC`, `TARGET_CC`, `HOST_CXX`, `TARGET_CXX`, `HOST_AR`, `TARGET_AR`,
  `CLAUDE_CODE_SHELL`, `LESSOPEN`, `LESSCLOSE`, `OPENSSL_CONF`, `BUNDLE_GEMFILE`, `WGETRC`
- prefixes: `BASH_FUNC_`, `CC_`, `CXX_`, `AR_`
- suffixes: `PATH` (in place of `_PATH`, so it also takes `CDPATH`, `FPATH`, `LOCPATH` and
  `NLSPATH`), `_CONFIG_FILE`, `_ARGS`, `_MIRROR`

`action-catalog.denied-variable-check` gains a sentence: a name that isn't a plain identifier
(`^[A-Za-z_][A-Za-z0-9_]*$`) is denied. It also gains two examples: the names the task named, and
names that aren't identifiers.

## Why

Julian's security sign-off of #7209 (HAL-21899) and his second pass on HAL-21935 found names that
still passed `isDeniedVariable`. The value of each one alone runs a program or changes where code
comes from:

- Bash imports `BASH_FUNC_<name>%%` as a function that replaces the command `<name>`.
- The go command runs `GOAUTH` and `GOCACHEPROG`.
- The Rust `cc` crate, cgo, configure scripts and cmake run the build tools.
- `less` runs `LESSOPEN` and `LESSCLOSE`, and Claude Code runs `CLAUDE_CODE_SHELL`.
- The config files run code or commands: an AWS config file's `credential_process`, a Gemfile, the
  `nodejs_conf` section of an OpenSSL config.
- Mirrors change where a tool downloads the binaries it then runs.

A hire's `adapterConfig.env` and a join's variables have no allow-list of key endings, so the
Inbox reads only the deny list for them.

A shell can't set a name that isn't an identifier, so only a program reads one. Denying them all
covers `BASH_FUNC_git%%` and the `cc` crate's hyphenated `CC_<target>` names without listing each
one. The prefix `BASH_FUNC_` stays as well, so the stepper's pattern names the rule.

The prefixes `CC_`, `CXX_` and `AR_` also deny a hire env such as `CC_TEST_REPORTER_ID`. Liam took
that on HAL-21945: the approve is refused and the user is told why, and that name could never be
bound anyway. For the same reason, a binding whose setting path ends in a part that isn't an
identifier now fails closed.

## What doesn't change

No name leaves the deny list: `PATH` takes every name `_PATH` took, and the allow-list of key
endings stays. No test is weakened: the golden names only grow. The golden entry for `NODE_PATH`
is now labelled `*PATH`. Each new prefix has a golden name that ends like a key, so the test that
`isDeniedVariable` agrees with the stepper's pattern still reaches the pattern's deny lookaheads.
Both requirements are still unreleased.

## Covers

- action-catalog.paperclip-bind-variable
- action-catalog.denied-variable-check
