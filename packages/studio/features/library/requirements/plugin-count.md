# library.plugin-count

- Status: active
- Since: unreleased
- Source: HAL-13187 (split from HAL-11646); rows P8 and P9 on HAL-11945

While the app is a phone and the Library's list of kinds shows, when the app gives the plugin count, the Plugins row shall show under its name how many plugins are added: "No plugins yet", "1 plugin", "2 plugins", and, when any of them isn't trusted yet, how many after a middle dot: "2 plugins · 1 not trusted yet". When the app gives no plugin count, or the count can't be read, the row shall show no count line.

## Examples

- Given a phone and two added plugins, one not trusted yet,
  when the list of kinds shows,
  then the Plugins row reads "2 plugins · 1 not trusted yet".
- Given a phone and no added plugins,
  when the list of kinds shows,
  then the Plugins row reads "No plugins yet".
- Given a phone whose agent host serves no plugin list,
  when the list of kinds shows,
  then the Plugins row has no count line.
