import type { TextParameter } from "@halonicjs/action-steppers";

// Shared by the Paperclip Secrets definitions. It sits next to src/paperclip/,
// not in it, because every file in a service folder is a definition.

/**
 * A Paperclip's host name; pages open there, over `https`. The pattern alone accepts any host:
 * Studio's review runs the request only when it is a Paperclip the user connected
 * (`action-steppers.paperclip-host`).
 */
export const paperclipHost: TextParameter = {
  kind: "text",
  pattern: /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?){1,8}$/,
};

/** The company's prefix in Paperclip's addresses, such as `ACME` in `https://paperclip.acme.example/ACME/…`. */
export const paperclipCompany: TextParameter = { kind: "text", pattern: /^[A-Za-z0-9]{1,16}$/ };

/** A secret's name, environment-variable style, as agents read it: `ANTHROPIC_API_KEY`. */
export const secretName: TextParameter = { kind: "text", pattern: /^[A-Z][A-Z0-9_]{0,63}$/ };

/**
 * Variable names a bound secret may never take, because the value alone would redirect an agent's
 * traffic, run code or point it at another folder: row C5's deny list (architecture note on
 * HAL-17491), extended in the security review of #6980 with package sources, older API-address
 * names, command and runtime-flag variables, and folder pointers, and on HAL-21899 with each
 * tool's config, wrapper, flag, toolchain, shell and loader variables, since a hire's or a join's
 * variables have no allow-list of key endings. HAL-21935 added the build tools that run like `CC`,
 * bash's exported functions, config-file and argument variables, and download mirrors. HAL-21986
 * added the programs make, CMake and the `cc` crate run for other languages, commands by kind,
 * .NET and Lua start-up code, gcloud's and Terraform's settings, and folder pointers ending in
 * `_ROOT`.
 */
export const deniedVariables = {
  exact: [
    "PATH",
    "NODE_OPTIONS",
    "NODE_EXTRA_CA_CERTS",
    "NODE_TLS_REJECT_UNAUTHORIZED",
    "BASH_ENV",
    "ENV",
    "GOPROXY",
    "PIP_INDEX_URL",
    "PIP_EXTRA_INDEX_URL",
    "UV_INDEX_URL",
    "UV_DEFAULT_INDEX",
    "OPENAI_API_BASE",
    "CLAUDE_CODE_SHELL_PREFIX",
    "EDITOR",
    "VISUAL",
    "BROWSER",
    "JAVA_TOOL_OPTIONS",
    "JDK_JAVA_OPTIONS",
    "PERL5OPT",
    "RUBYOPT",
    "BUN_OPTIONS",
    "HOME",
    "XDG_CONFIG_HOME",
    "CLAUDE_CONFIG_DIR",
    "CODEX_HOME",
    "ZDOTDIR",
    "GNUPGHOME",
    "TMP",
    "TEMP",
    "RUSTC",
    "RUSTDOC",
    "RUSTUP_TOOLCHAIN",
    "GOTOOLCHAIN",
    "GOSUMDB",
    "GONOSUMDB",
    "GOINSECURE",
    "GONOPROXY",
    "GOPRIVATE",
    "GOENV",
    "GOPATH",
    "GOROOT",
    "CC",
    "CXX",
    "SHELL",
    "SHELLOPTS",
    "BASHOPTS",
    "PS4",
    "PROMPT_COMMAND",
    "PAGER",
    "MANPAGER",
    "PERL5LIB",
    "PERLLIB",
    "RUBYLIB",
    "CLASSPATH",
    "ANTHROPIC_CUSTOM_HEADERS",
    "GOAUTH",
    "GOCACHEPROG",
    "AR",
    "LD",
    "CPP",
    "FC",
    "GCCGO",
    "RANLIB",
    "MAKE",
    "PKG_CONFIG",
    "CLAUDE_CODE_SHELL",
    "LESSOPEN",
    "LESSCLOSE",
    "OPENSSL_CONF",
    "BUNDLE_GEMFILE",
    "WGETRC",
    "COMSPEC",
    "KUBECONFIG",
    "DOCKER_CONFIG",
    "AWS_SHARED_CREDENTIALS_FILE",
    "GOOGLE_EXTERNAL_ACCOUNT_ALLOW_EXECUTABLES",
    "CMAKE",
    "EMCMAKE",
    "EMMAKE",
    "NVCC",
    "RM",
    "AS",
    "YACC",
    "LEX",
    "MAKEFILES",
    "DOTNET_STARTUP_HOOKS",
    "CUDACXX",
    "CUDAHOSTCXX",
    "HIPCXX",
    "HIPHOSTCXX",
    "OBJC",
    "OBJCXX",
    "RC",
    "SWIFTC",
    "ISPC",
    "ASM",
  ],
  prefixes: [
    "LD_",
    "DYLD_",
    "GIT_",
    "PAPERCLIP_",
    "PYTHON",
    "SSL_CERT_",
    "NPM_CONFIG_",
    "AWS_ENDPOINT_URL",
    "CARGO_TARGET_",
    "CARGO_BUILD_",
    "OPENCODE_",
    "XDG_",
    "CLAUDE_CODE_USE_",
    // Bash imports `BASH_FUNC_<name>%%` as a function that replaces the command `<name>`.
    "BASH_FUNC_",
    // The Rust `cc` and `pkg-config` crates' per-target and host or target tools and flags, such as
    // `CC_x86_64_unknown_linux_gnu`, `HOST_RANLIB` or `TARGET_PKG_CONFIG`.
    "CC_",
    "CXX_",
    "AR_",
    "RANLIB_",
    "CFLAGS_",
    "CXXFLAGS_",
    "ARFLAGS_",
    "RANLIBFLAGS_",
    "PKG_CONFIG_",
    "HOST_",
    "TARGET_",
    // CMake's compiler and linker launchers and its toolchain file.
    "CMAKE_",
    // The `cmake` crate's Emscripten wrappers and the `cc` crate's CUDA compiler, in their per-target
    // forms, and CMake's assembler dialects, such as `ASM_NASM`.
    "NVCC_",
    "EMCMAKE_",
    "EMMAKE_",
    "ASM_",
    // Lua's start-up code and module paths in their versioned forms, such as `LUA_INIT_5_4`.
    "LUA_",
    // Every gcloud property, such as `CLOUDSDK_PYTHON` or `CLOUDSDK_API_ENDPOINT_OVERRIDES_<API>`.
    "CLOUDSDK_",
    // Terraform's per-command arguments, such as `TF_CLI_ARGS_init`.
    "TF_CLI_ARGS",
  ],
  // The suffixes from `_INDEX` on catch package sources, run flags and folder pointers by kind,
  // since a list of single names keeps trailing; no usual key or token name ends with one.
  suffixes: [
    "_PROXY",
    "_BASE_URL",
    "_API_URL",
    "_CA_BUNDLE",
    "_ENDPOINT",
    "_HOST",
    "_INDEX",
    "_INDEX_URL",
    "_FIND_LINKS",
    "_REGISTRY",
    "_SERVER",
    "_OPTS",
    "_OPTIONS",
    "_HOME",
    "_DIR",
    "TMPDIR",
    "PATH",
    "_API_BASE",
    "_WRAPPER",
    "_ASKPASS",
    "FLAGS",
    "_CONFIG_FILE",
    "_ARGS",
    "_MIRROR",
    "_EDITOR",
    "_PAGER",
    "_BROWSER",
    "_ROOT",
  ],
} as const;

/**
 * The endings a bound secret's variable must have, so it names a key and nothing else: a deny list
 * alone keeps missing config, flag and wrapper variables (HAL-21261).
 */
export const allowedVariableEndings = [
  "_KEY",
  "_KEY_ID",
  "_TOKEN",
  "_SECRET",
  "_PASSWORD",
  "_PAT",
] as const;

/**
 * The environment variable an agent reads a bound secret as: a {@link secretName} that ends with
 * one of {@link allowedVariableEndings}, and never one on {@link deniedVariables}. The lookaheads
 * are fine here because the variable is never in a route, so the shell's regex engine never reads
 * this pattern.
 */
export const bindableVariable: TextParameter = {
  kind: "text",
  pattern: new RegExp(
    `^(?=[A-Z0-9_]*(?:${allowedVariableEndings.join("|")})$)` +
      `(?!(?:${deniedVariables.exact.join("|")})$)` +
      `(?!(?:${deniedVariables.prefixes.join("|")}))` +
      `(?![A-Z0-9_]*(?:${deniedVariables.suffixes.join("|")})$)` +
      "[A-Z][A-Z0-9_]{0,63}$",
  ),
};

/** The Paperclip Secrets page of one company. */
export const secretsPage = "https://{host}/{company}/company/settings/secrets";
