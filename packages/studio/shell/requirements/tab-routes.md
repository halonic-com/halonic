# shell.tab-routes

- Status: active
- Since: unreleased
- Source: HAL-21567 (renderer prep 4a, plan HAL-21548)

The shell shall keep each window tab's history as the app's navigation (`@halonicjs/app`): a list of routes, `{ view, params }`, and the position the tab shows. The shell shall turn a place into a route and back without loss: the first segment of the place's key shall be the view and the rest of the key the `path` parameter, and a step and its count shall be the `step` and `asked` parameters. When a key doesn't start with a view name, the shell shall use the view `place` with the whole key in the `key` parameter. A tab's history shall keep at most 100 places; when a tab goes to a new place past that, the shell shall drop the oldest place.

## Examples

- Given the place `agent/acme/sorter`,
  then its route is the view `agent` with `path` `acme/sorter`, and that route turns back into `agent/acme/sorter`.
- Given the place `run/local/r1` asked for the step `s2` once,
  then its route is the view `run` with `path` `local/r1`, `step` `s2` and `asked` `1`.
- Given the place `Plugin:Weather`,
  then its route is the view `place` with `key` `Plugin:Weather`.
- Given a tab that has gone to 100 places,
  when it goes to one more,
  then its history still holds 100 places and the first one is gone.
