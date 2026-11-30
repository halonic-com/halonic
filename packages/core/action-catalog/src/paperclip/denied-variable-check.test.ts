import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { isDeniedVariable } from "../denied-variables.ts";
import { bindableVariable } from "../paperclip-parameters.ts";
import { allowedVariables, deniedVariables } from "./denied-variables.test-helper.ts";

const goldenNames = [...deniedVariables.map(([, variable]) => variable), ...allowedVariables];

verifies("action-catalog.denied-variable-check", () => {
  describe("isDeniedVariable", () => {
    it("agrees with the stepper's pattern on every golden name", () => {
      for (const name of goldenNames) {
        expect(isDeniedVariable(name), name).toBe(!bindableVariable.pattern.test(name));
      }
    });

    it("finds a denied name in any case", () => {
      for (const name of ["node_options", "Ld_Preload", "docker_host", "path"]) {
        expect(isDeniedVariable(name), name).toBe(true);
      }
    });

    it("denies the config, wrapper and flag names a hire or a join could set", () => {
      for (const name of [
        "OPENCODE_CONFIG_CONTENT",
        "AZURE_API_BASE",
        "RUSTC_WRAPPER",
        "RUSTFLAGS",
      ]) {
        expect(isDeniedVariable(name), name).toBe(true);
      }
    });

    it("denies the names whose value alone runs a build tool, a bash function or a download", () => {
      for (const name of [
        "BASH_FUNC_git%%",
        "GOAUTH",
        "GOCACHEPROG",
        "TARGET_CC",
        "CC_x86_64_unknown_linux_gnu",
        "PKG_CONFIG",
        "CDPATH",
        "AWS_CONFIG_FILE",
        "ELECTRON_MIRROR",
      ]) {
        expect(isDeniedVariable(name), name).toBe(true);
      }
    });

    it("denies the cc and pkg-config crates' other forms, CMake, COMSPEC and credential files", () => {
      for (const name of [
        "HOST_RANLIB",
        "CFLAGS_x86_64_unknown_linux_gnu",
        "TARGET_PKG_CONFIG",
        "CMAKE_C_COMPILER_LAUNCHER",
        "COMSPEC",
        "KUBECONFIG",
        "DOCKER_CONFIG",
        "AWS_SHARED_CREDENTIALS_FILE",
        "GOOGLE_EXTERNAL_ACCOUNT_ALLOW_EXECUTABLES",
      ]) {
        expect(isDeniedVariable(name), name).toBe(true);
      }
    });

    it("denies the programs make and CMake run, commands by kind, start-up code and _ROOT folders", () => {
      for (const name of [
        "CMAKE",
        "NVCC_x86_64_unknown_linux_gnu",
        "MAKEFILES",
        "GH_EDITOR",
        "PSQL_PAGER",
        "DOTNET_STARTUP_HOOKS",
        "LUA_INIT_5_4",
        "CLOUDSDK_PYTHON",
        "TF_CLI_ARGS_init",
        "VCPKG_ROOT",
      ]) {
        expect(isDeniedVariable(name), name).toBe(true);
      }
    });

    it("denies every name that isn't a plain identifier", () => {
      for (const name of ["", "1ACME_TOKEN", "ACME-TOKEN", "ACME.TOKEN", "ACME TOKEN", "ÉDITOR"]) {
        expect(isDeniedVariable(name), JSON.stringify(name)).toBe(true);
      }
    });

    it("takes a key's own name in any case", () => {
      for (const name of ["github_token", "Anthropic_Api_Key"]) {
        expect(isDeniedVariable(name), name).toBe(false);
      }
    });
  });
});
