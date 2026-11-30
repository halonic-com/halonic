# Decision: row C5's deny list takes the cc and pkg-config crates' other forms, CMake, COMSPEC and credential files

- Approval: Liam decided the names on HAL-21967; Liam approves this note by signing it
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:NUBFqGpDoewxmtUtPy3gESfgTDEmUTC5qpCXLBMiqRcsYSJowOnR8OlC8td3HawNIznU5W3nw6frD1E3cOHoBg==
- Task: HAL-21956

## What changes

`deniedVariables` gains names, and the deny list's sentence in
`action-catalog.paperclip-bind-variable` lists them:

- exact: `COMSPEC`, `KUBECONFIG`, `DOCKER_CONFIG`, `AWS_SHARED_CREDENTIALS_FILE`,
  `GOOGLE_EXTERNAL_ACCOUNT_ALLOW_EXECUTABLES`
- prefixes: `RANLIB_`, `CFLAGS_`, `CXXFLAGS_`, `ARFLAGS_`, `RANLIBFLAGS_`, `PKG_CONFIG_`, `HOST_`,
  `TARGET_`, `CMAKE_`

The six exact names `HOST_CC`, `TARGET_CC`, `HOST_CXX`, `TARGET_CXX`, `HOST_AR` and `TARGET_AR`
leave the exact list, since the prefixes `HOST_` and `TARGET_` now take them.

`action-catalog.denied-variable-check` says a plain identifier starts with "a letter from A to Z,
in either case, or `_`", as the code reads it (`[A-Za-z_]`). It gains two examples: the names this
task named, and `ÉDITOR` among the names that aren't identifiers.

## Why

Julian's security review of #7217 (HAL-21935) found names that still passed `isDeniedVariable`.
The value of each one alone runs a program:

- The Rust `cc` crate reads every tool and flag as `<VAR>_<target>`, `HOST_<VAR>` and
  `TARGET_<VAR>`, such as `HOST_RANLIB` or `CFLAGS_x86_64_unknown_linux_gnu`, and the `pkg-config`
  crate reads the program it runs the same way (`TARGET_PKG_CONFIG`). Flags can run a command
  (gcc's `-wrapper`).
- CMake puts `CMAKE_<LANG>_COMPILER_LAUNCHER` and `CMAKE_<LANG>_LINKER_LAUNCHER` in front of every
  compile or link, and runs the CMake code in `CMAKE_TOOLCHAIN_FILE`.
- `COMSPEC` is Windows' `SHELL`.
- A kubeconfig's `exec` entry, a Docker config's `credHelpers` or `credsStore`, and an AWS
  credentials file's `credential_process` run a command for credentials.
- `GOOGLE_EXTERNAL_ACCOUNT_ALLOW_EXECUTABLES=1` lets Google's auth libraries run a credentials
  file's `credential_source.executable`. Denying only this flag keeps
  `GOOGLE_APPLICATION_CREDENTIALS` allowed.

The prefixes `HOST_` and `TARGET_` also deny a hire env such as `HOST_API_KEY`. Liam took that on
HAL-21967: the approve is refused and the user is told why.

## What doesn't change

No name leaves the deny list: the prefixes take every name the six exact `HOST_` and `TARGET_`
names took. No test is weakened: the golden names only grow, and the six golden names for those
exact names stay, now labelled `HOST_*` and `TARGET_*`. Each new prefix has a golden name that ends
like a key, so the test that `isDeniedVariable` agrees with the stepper's pattern still reaches the
pattern's deny lookaheads. `ARM_CLIENT_SECRET` and `ARM_ACCESS_KEY` join the allowed names, so a
test fails if `AR_` loses its underscore. Both requirements are still unreleased.

## Covers

- action-catalog.paperclip-bind-variable
- action-catalog.denied-variable-check
