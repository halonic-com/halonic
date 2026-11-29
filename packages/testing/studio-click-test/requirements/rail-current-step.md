# studio-click-test.rail-current-step

- Status: active
- Since: unreleased
- Source: HAL-20944; Nora's review of #6912

When the click test runs the rail step, it shall close a Settings dialog left open, widen the window to 1280 × 800, pass when there is exactly one `nav` named "Apps" and one named "Places", and give the window its size back. It shall read the names "Apps" and "Places" from `screenText`, each checked against its file. It shall fail as `RAIL_LANDMARKS`, with the counts it saw, when the two landmarks aren't there once each.

## Examples

- Given the rail and the sidebar,
  then the step passes and clicks nothing.
- Given two `nav`s named "Places" and none named "Apps",
  then the step fails as `RAIL_LANDMARKS`, saying it found 0 and 2.
