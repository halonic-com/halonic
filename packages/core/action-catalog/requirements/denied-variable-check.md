# action-catalog.denied-variable-check

- Status: active
- Since: unreleased
- Source: Julian's security review of #6980 (HAL-21241), minor 3; task HAL-21249; Liam's plan OK on HAL-21476

The action-catalog package shall tell whether a variable name is on row C5's deny list (`action-catalog.paperclip-bind-variable`), in any case, from the same list as the `paperclip.bind-secret@1` variable pattern, so every approve that sets a variable for an agent checks one list.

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
- Given `github_token`,
  when it is checked,
  then it is not denied.
