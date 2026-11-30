# action-catalog.denied-variable-check

- Status: active
- Since: unreleased
- Source: Julian's security review of #6980 (HAL-21241), minor 3; task HAL-21249; Liam's plan OK on HAL-21476; names that aren't plain identifiers denied on Liam's call on HAL-21945 (HAL-21935); Julian's review of #7217, nit 3 (HAL-21956); names added on Liam's call on HAL-21995 (HAL-21986)

The action-catalog package shall tell whether a variable name is on row C5's deny list (`action-catalog.paperclip-bind-variable`), in any case, from the same list as the `paperclip.bind-secret@1` variable pattern, so every approve that sets a variable for an agent checks one list.

If a variable name isn't a plain identifier (a letter from A to Z, in either case, or `_`, then such letters, digits or `_`), then the action-catalog package shall tell that it is denied, since a shell can't set such a name and only a program reads it, such as bash's `BASH_FUNC_git%%`.

## Examples

- Given each golden name of the deny list's test and each key name it takes,
  when it is checked,
  then it is denied exactly when the variable pattern refuses it.
- Given `node_options`, `Ld_Preload` or `docker_host`,
  when it is checked,
  then it is denied.
- Given `OPENCODE_CONFIG_CONTENT`, `AZURE_API_BASE`, `RUSTC_WRAPPER` or `RUSTFLAGS`,
  when it is checked,
  then it is denied.
- Given `BASH_FUNC_git%%`, `GOAUTH`, `GOCACHEPROG`, `TARGET_CC`, `CC_x86_64_unknown_linux_gnu` or `PKG_CONFIG`,
  when it is checked,
  then it is denied.
- Given `HOST_RANLIB`, `CFLAGS_x86_64_unknown_linux_gnu`, `TARGET_PKG_CONFIG`, `CMAKE_C_COMPILER_LAUNCHER`, `COMSPEC`, `KUBECONFIG`, `DOCKER_CONFIG`, `AWS_SHARED_CREDENTIALS_FILE` or `GOOGLE_EXTERNAL_ACCOUNT_ALLOW_EXECUTABLES`,
  when it is checked,
  then it is denied.
- Given `CMAKE`, `NVCC_x86_64_unknown_linux_gnu`, `MAKEFILES`, `GH_EDITOR`, `PSQL_PAGER`, `DOTNET_STARTUP_HOOKS`, `LUA_INIT_5_4`, `CLOUDSDK_PYTHON`, `TF_CLI_ARGS_init` or `VCPKG_ROOT`,
  when it is checked,
  then it is denied.
- Given an empty name, `1ACME_TOKEN`, `ACME-TOKEN` or `ÉDITOR`,
  when it is checked,
  then it is denied.
- Given `github_token`,
  when it is checked,
  then it is not denied.
