# open-timings.first-page

- Status: draft
- Since: unreleased
- Source: HAL-21487, from the HAL-21469 load-time breakdown (option F)

When it reads Studio's `shell.log`, the summary shall add the shell's first page line (`studio.src-tauri.open-timings`) as the rows `page loaded` for the whole, then `page loaded: webview` and `page loaded: page`, before the agent host's rows. When it is given the page's paint entries, read through WebView2's DevTools port during the measured start, the summary shall add the rows `first paint` and `first contentful paint`, in milliseconds after the page started loading, after the `page loaded` rows and, when the `webview` step is known, the same rows from the shell's start, named `first paint after the shell started` and `first contentful paint after the shell started`. Paint entries that can't be read shall add no rows and flag nothing.

## Examples

- Given a log whose first page line says `webview 900 ms, page 300 ms (1200 ms in all)`,
  when the summary reads it,
  then the table starts with the rows `page loaded` 1200, `page loaded: webview` 900 and `page loaded: page` 300.
- Given that log and paint entries of `first-paint` at 410.6 ms and `first-contentful-paint` at 450 ms,
  when the summary reads them,
  then the rows `first paint` 411, `first contentful paint` 450, `first paint after the shell started` 1311 and `first contentful paint after the shell started` 1350 follow the `page loaded` rows.
- Given paint entries that aren't JSON,
  when the summary reads them,
  then the table has no paint rows.
