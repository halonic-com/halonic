# action-catalog.agent-variable-check

- Status: active
- Since: unreleased
- Source: Liam's call on HAL-21995 ("A, then B"); task HAL-22006; Liam's plan OK on HAL-22006; `isKeyShapedVariable` on Liam's plan OK on HAL-22020

The action-catalog package shall tell whether a variable name that a hire or an agent's join sets is allowed: it is allowed only when, in any case, it ends with one of the endings a bound secret's variable must have (`_KEY`, `_KEY_ID`, `_TOKEN`, `_SECRET`, `_PASSWORD`, `_PAT`) or it is one of the plain settings `TZ`, `LANG`, `LC_ALL`, `LOG_LEVEL`, `NO_COLOR`, `FORCE_COLOR` or `CI`.

The action-catalog package shall also tell whether a variable name is key-shaped, as a bound secret's variable must be: it ends, in any case, with one of those endings. A plain setting is not key-shaped.

If a variable name is denied by row C5's deny list (`action-catalog.denied-variable-check`), then the action-catalog package shall tell that it is neither allowed nor key-shaped, even when it ends like a key.

## Examples

- Given `ACME_API_KEY`, `acme_deploy_token`, `ACME_KEY_ID`, `ACME_SECRET`, `ACME_PASSWORD` or `ACME_PAT`,
  when it is checked,
  then it is allowed.
- Given `TZ`, `LANG`, `LC_ALL`, `LOG_LEVEL`, `NO_COLOR`, `FORCE_COLOR`, `CI` or `log_level`,
  when it is checked,
  then it is allowed, but not key-shaped.
- Given `ACME_API_KEY` or `acme_deploy_token`,
  when it is checked,
  then it is key-shaped.
- Given `ACME_REGION`, `ACME_MODEL`, `GIT_SSH`, `DEBUG` or `ACME_TOKENS`,
  when it is checked,
  then it is not allowed.
- Given `PAPERCLIP_API_KEY`, `PAPERCLIP_AGENT_PRIVATE_KEY`, `NPM_CONFIG_AUTH_TOKEN` or `npm_config_auth_token`,
  when it is checked,
  then it is neither allowed nor key-shaped.
- Given each golden name of the deny list's test,
  when it is checked,
  then it is not allowed.
