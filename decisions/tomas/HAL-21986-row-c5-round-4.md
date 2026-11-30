# Decision: row C5's deny list takes the programs make and CMake run, commands by kind, start-up code, gcloud and Terraform settings, and `_ROOT` folders

- Approval: Liam decided the names on HAL-21995; Liam approves this note by signing it
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:mBhL7TXuUez6gB9Hh1EMefIA1T0wZ+X4ur41EdkIvlfZko4uLNEzLxdnp2RPf2dBZ6c2vXb6IWFI4jMES/rkCw==
- Task: HAL-21986

## What changes

`deniedVariables` gains names, and the deny list's sentence in
`action-catalog.paperclip-bind-variable` lists them:

- exact: `CMAKE`, `EMCMAKE`, `EMMAKE`, `NVCC`, `RM`, `AS`, `YACC`, `LEX`, `MAKEFILES`,
  `DOTNET_STARTUP_HOOKS`, `CUDACXX`, `CUDAHOSTCXX`, `HIPCXX`, `HIPHOSTCXX`, `OBJC`, `OBJCXX`, `RC`,
  `SWIFTC`, `ISPC`, `ASM`
- prefixes: `NVCC_`, `EMCMAKE_`, `EMMAKE_`, `ASM_`, `LUA_`, `CLOUDSDK_`, `TF_CLI_ARGS`
- suffixes: `_EDITOR`, `_PAGER`, `_BROWSER`, `_ROOT`

`GOROOT` stays an exact name, since `_ROOT` doesn't take it. `CLOUDSDK_PYTHON` and
`CLOUDSDK_CONFIG` aren't exact names: the `CLOUDSDK_` prefix takes them, and each keeps a golden
name. `action-catalog.denied-variable-check` gains one example with ten of the names, and the
Source line of `action-catalog.paperclip-bind-variable` gets its missing commas back.

## Why

Julian's security review of #7224 (HAL-21956, and his comment on HAL-21986) found names that still
passed `isDeniedVariable`. A hire's `adapterConfig.env` and a join's `agentDefaultsPayload.env` take
any name, so this list is their only fence. The value of each one alone runs a program or code:

- The `cmake` crate runs `CMAKE`, `EMCMAKE` and `EMMAKE` (and their per-target forms); the `cc`
  crate runs `NVCC` in its four forms, and nvcc runs `NVCC_CCBIN`.
- CMake runs the per-language compilers `ASM` and `ASM_<dialect>`, `CUDACXX`, `CUDAHOSTCXX`,
  `HIPCXX`, `HIPHOSTCXX`, `OBJC`, `OBJCXX`, `RC`, `SWIFTC` and `ISPC` at a build folder's first
  configure, the kind `CC`, `CXX` and `FC` already are.
- GNU make runs `$(RM)`, `$(AS)`, `$(YACC)` and `$(LEX)` from the environment, and reads the
  makefiles `MAKEFILES` names first; a makefile runs `$(shell …)` while it is read.
- `gh` runs `GH_EDITOR`, `GH_PAGER` and `GH_BROWSER`, and psql runs `PSQL_EDITOR` and
  `PSQL_PAGER`: commands by kind, as `_WRAPPER` and `_ASKPASS` take them.
- .NET runs the startup hooks `DOTNET_STARTUP_HOOKS` names before `Main`; `lua` runs `LUA_INIT`
  and its versioned names as code, and `LUA_PATH_5_4` and `LUA_CPATH_5_4` pick its modules.
- gcloud runs `CLOUDSDK_PYTHON`, reads its config from `CLOUDSDK_CONFIG`, and takes every property
  as `CLOUDSDK_<SECTION>_<PROPERTY>`, so `CLOUDSDK_API_ENDPOINT_OVERRIDES_<API>` sends its calls,
  with the user's token, elsewhere. `TF_CLI_ARGS_init=-plugin-dir=<folder>` installs Terraform
  providers that later plans run.
- `<Name>_ROOT` is where CMake's `find_package` runs `<Name>Config.cmake` from, `VCPKG_ROOT` gives
  vcpkg's toolchain file, `ANDROID_SDK_ROOT` and `ANDROID_NDK_ROOT` hold the tools a build runs,
  and pyenv puts `$PYENV_ROOT/shims` on `PATH`: folder pointers, as `_HOME` and `_DIR` take them.

The new names also refuse a hire env such as `PROJECT_ROOT`, `LUA_*` or `CLOUDSDK_*`. Liam took
that on HAL-21995: the approve is refused and the user is told why. He also asked for an allow-list
for hire and join env after this change (a follow-up under HAL-17488), since every round has found
a new kind of name.

## What doesn't change

No name leaves the deny list and no test is weakened: the golden names only grow. Each new name has
a golden name, and each new prefix has one that ends like a key, so the test that
`isDeniedVariable` agrees with the stepper's pattern still reaches the pattern's deny lookaheads.
A suffix can't have such a name, since a name ending in `_ROOT` doesn't end like a key; the
pattern's key-ending lookahead refuses those. `LUAROCKS_API_KEY`, `ASSEMBLYAI_API_KEY` and
`TF_TOKEN` join the allowed names, so a test fails if `LUA_` or `ASM_` loses its underscore, if
`AS` becomes a prefix, or if `TF_CLI_ARGS` becomes `TF_`. Both requirements are still unreleased.

## Covers

- action-catalog.paperclip-bind-variable
- action-catalog.denied-variable-check
