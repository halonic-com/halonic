# kit.content-header-hairline

- Status: active
- Since: unreleased
- Source: HAL-20742's SCREENS.md: the content-pane header has a hairline under it, not the shadow, where the pane under it has the header's colour (Code, Runs); HAL-21092

Where a `ContentHeader` is given the hairline edge, it shall draw a 1px line in the `border` colour under it instead of the soft shadow, in light, in dark and in forced colours alike. Without an edge, it shall keep the shadow of `kit.content-header`.

## Examples

- Given the hairline edge,
  when the header renders,
  then it has a 1px line in the `border` colour under it and no shadow.
- Given no edge,
  when the header renders,
  then it has the shadow and no line under it in light.
