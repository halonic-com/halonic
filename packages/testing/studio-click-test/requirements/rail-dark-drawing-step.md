# studio-click-test.rail-dark-drawing-step

- Status: active
- Since: unreleased
- Source: HAL-21071: follow-ups from the reviews of #6933 and #6940; the click step for `shell.rail-dot-seat` and `shell.rail-inner-mark`

When the rail dark drawing step runs, the click test shall set Settings › Appearance › Theme to Dark, put the window on the workspace with no Settings over it, select Runs on the rail, make the window wide (`studio-click-test.wide-window`), and read its drawing: its solid fill shall be `--color-rail-glass` (rgb(10, 22, 48)), its edge the text colour, the rail's white dot shall read on the glass at 3:1 or more, and the stroke of its `[data-rail-marks]` paths shall read on the glass at 3:1 or more. It shall then set Theme to Light and fail as `RAIL_MARKS_SHOWN` when the marks' stroke isn't clear. It shall set Theme back to System whatever it found. It shall fail as `NO_RAIL_DRAWING` when no selected drawing shows, `RAIL_NOT_GLASS`, `RAIL_EDGE`, `RAIL_DOT_UNSEEN` or `RAIL_MARKS_UNSEEN` for the check that fails.

## Examples

- Given the demo in dark with Runs selected and the kit's glass,
  then the step passes and Theme is System again.
- Given a drawing filled in the near-white text colour,
  then the step fails as `RAIL_NOT_GLASS`.
- Given inner marks with a clear stroke in dark,
  then the step fails as `RAIL_MARKS_UNSEEN`.
