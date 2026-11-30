# action-catalog.paperclip-bind-variable

- Status: active
- Since: unreleased
- Source: stream HAL-17488 (user-only action steppers); architecture note on HAL-17491, rows C1 and C5; Julian's security sign-off of #6728 (HAL-20401); Liam's plan OK on HAL-21110; the deny list extended in the security review of #6980 (HAL-21241, HAL-21250); the allow-list decided on HAL-21260, plan OK on HAL-21261; names added on Liam's call on HAL-21926 (HAL-21899), on HAL-21945 (HAL-21935), on HAL-21967 (HAL-21956) and on HAL-21995 (HAL-21986)

If a request for `paperclip.bind-secret@1` names a `variable` that doesn't end with `_KEY`, `_KEY_ID`, `_TOKEN`, `_SECRET`, `_PASSWORD` or `_PAT`, then the action-catalog package shall refuse its parameters, so the variable names a key and never a config, flag or wrapper variable such as `OPENCODE_CONFIG`, `AZURE_API_BASE`, `RUSTFLAGS` or `RUSTC_WRAPPER`.

If a request for `paperclip.bind-secret@1` names a `variable` on the deny list, then the action-catalog package shall refuse its parameters. The deny list holds the names `PATH`, `NODE_OPTIONS`, `NODE_EXTRA_CA_CERTS`, `NODE_TLS_REJECT_UNAUTHORIZED`, `BASH_ENV`, `ENV`, `GOPROXY`, `PIP_INDEX_URL`, `PIP_EXTRA_INDEX_URL`, `UV_INDEX_URL`, `UV_DEFAULT_INDEX`, `OPENAI_API_BASE`, `CLAUDE_CODE_SHELL_PREFIX`, `EDITOR`, `VISUAL`, `BROWSER`, `JAVA_TOOL_OPTIONS`, `JDK_JAVA_OPTIONS`, `PERL5OPT`, `RUBYOPT`, `BUN_OPTIONS`, `HOME`, `XDG_CONFIG_HOME`, `CLAUDE_CONFIG_DIR`, `CODEX_HOME`, `ZDOTDIR`, `GNUPGHOME`, `TMP`, `TEMP`, `RUSTC`, `RUSTDOC`, `RUSTUP_TOOLCHAIN`, `GOTOOLCHAIN`, `GOSUMDB`, `GONOSUMDB`, `GOINSECURE`, `GONOPROXY`, `GOPRIVATE`, `GOENV`, `GOPATH`, `GOROOT`, `CC`, `CXX`, `SHELL`, `SHELLOPTS`, `BASHOPTS`, `PS4`, `PROMPT_COMMAND`, `PAGER`, `MANPAGER`, `PERL5LIB`, `PERLLIB`, `RUBYLIB`, `CLASSPATH`, `ANTHROPIC_CUSTOM_HEADERS`, `GOAUTH`, `GOCACHEPROG`, `AR`, `LD`, `CPP`, `FC`, `GCCGO`, `RANLIB`, `MAKE`, `PKG_CONFIG`, `CLAUDE_CODE_SHELL`, `LESSOPEN`, `LESSCLOSE`, `OPENSSL_CONF`, `BUNDLE_GEMFILE`, `WGETRC`, `COMSPEC`, `KUBECONFIG`, `DOCKER_CONFIG`, `AWS_SHARED_CREDENTIALS_FILE`, `GOOGLE_EXTERNAL_ACCOUNT_ALLOW_EXECUTABLES`, `CMAKE`, `EMCMAKE`, `EMMAKE`, `NVCC`, `RM`, `AS`, `YACC`, `LEX`, `MAKEFILES`, `DOTNET_STARTUP_HOOKS`, `CUDACXX`, `CUDAHOSTCXX`, `HIPCXX`, `HIPHOSTCXX`, `OBJC`, `OBJCXX`, `RC`, `SWIFTC`, `ISPC` and `ASM`; a name that starts with `LD_`, `DYLD_`, `GIT_`, `PAPERCLIP_`, `PYTHON`, `SSL_CERT_`, `NPM_CONFIG_`, `AWS_ENDPOINT_URL`, `CARGO_TARGET_`, `CARGO_BUILD_`, `OPENCODE_`, `XDG_`, `CLAUDE_CODE_USE_`, `BASH_FUNC_`, `CC_`, `CXX_`, `AR_`, `RANLIB_`, `CFLAGS_`, `CXXFLAGS_`, `ARFLAGS_`, `RANLIBFLAGS_`, `PKG_CONFIG_`, `HOST_`, `TARGET_`, `CMAKE_`, `NVCC_`, `EMCMAKE_`, `EMMAKE_`, `ASM_`, `LUA_`, `CLOUDSDK_` or `TF_CLI_ARGS`; and a name that ends with `_PROXY`, `_BASE_URL`, `_API_URL`, `_CA_BUNDLE`, `_ENDPOINT`, `_HOST`, `_INDEX`, `_INDEX_URL`, `_FIND_LINKS`, `_REGISTRY`, `_SERVER`, `_OPTS`, `_OPTIONS`, `_HOME`, `_DIR`, `TMPDIR`, `PATH`, `_API_BASE`, `_WRAPPER`, `_ASKPASS`, `FLAGS`, `_CONFIG_FILE`, `_ARGS`, `_MIRROR`, `_EDITOR`, `_PAGER`, `_BROWSER` or `_ROOT`.

The secret's own `name` shall keep the plain secret-name pattern, since it never becomes an environment variable by itself.

## Examples

- Given `variable: "ANTHROPIC_BASE_URL"`, `"LD_PRELOAD"` or `"DOCKER_HOST"`,
  when the parameters are parsed,
  then they are refused.
- Given `variable: "OPENCODE_CONFIG"`, `"AZURE_API_BASE"`, `"RUSTFLAGS"` or `"MY_TOKEN_FILE"`,
  when the parameters are parsed,
  then they are refused.
- Given `variable: "GIT_TOKEN"`, `"PAPERCLIP_API_KEY"` or `"OPENCODE_API_KEY"`, each with an allowed ending but on the deny list,
  when the parameters are parsed,
  then they are refused.
- Given `variable: "ANTHROPIC_API_KEY"`, `"AWS_ACCESS_KEY_ID"` or `"SLACK_TOKEN"`,
  when the parameters are parsed,
  then they are taken.
