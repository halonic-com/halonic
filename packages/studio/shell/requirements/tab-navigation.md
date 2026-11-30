# shell.tab-navigation

- Status: active
- Since: unreleased
- Source: HAL-21567 (renderer prep 4a, plan HAL-21548)

The shell shall give each open workspace the app's navigation commands, `nav.go`, `nav.back`, `nav.forward` and `nav.current`, over its window tabs: they shall move the active tab through its history and send `nav.changed` after each move. The title bar's Back and Forward shall run `nav.back` and `nav.forward`. The shell shall register one view for each place, item kind and rail page that features add, and the view `place` for a place named freely; when `nav.go` names any other view, the shell shall refuse it and leave the tabs as they were. When a route's `asked` parameter isn't a whole count, the shell shall leave the count out instead of reading a number that isn't one.

## Examples

- Given a tab that went from Home to Workflows,
  when `nav.back` runs,
  then the tab shows Home, and `nav.changed` says it can go forward.
- Given the Inbox place,
  when `nav.go` runs with `inbox`,
  then the active tab shows Inbox.
- Given no feature adds the view `nowhere`,
  when `nav.go` runs with `nowhere`,
  then it answers that the view isn't registered, and the tab still shows where it was.
- Given the route `run?path=local%2Fr1&step=s2&asked=x`,
  then its place is `run/local/r1` on the step `s2`, without a count.
