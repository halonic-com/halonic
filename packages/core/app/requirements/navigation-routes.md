# app.navigation-routes

- Status: active
- Since: unreleased
- Source: HAL-21567 (board item 6 of HAL-21548: navigation as data, with a stable route format for deep links)

The kernel shall treat a route as plain data `{ view, params }`, where `view` is a view name and every parameter value is a string. The kernel shall give each route one text form, `view?name=value&…`, with the parameters sorted by name and their values URI-encoded, and parsing that text shall give the same route back; a trailing `?` with nothing after it shall read as no parameters. If the text names no view, a malformed view, a malformed or repeated parameter, or a value that isn't valid URI encoding, then parsing shall answer a problem as plain data and not throw. Features shall register the views they draw in a route table; if a view is registered twice, then the table shall refuse it. A window's or tab's history shall be plain data `{ entries, position }`, changed only by functions that return a new history; it shall keep at most 100 routes, dropping the oldest. When a client sends `nav.go` with a route, the kernel shall show that route, dropping the routes forward of the current one, or with `replace` put it in the current route's place and keep the routes forward of it; when it sends `nav.back` or `nav.forward`, the kernel shall step through the history; and each move shall send `nav.changed` with the route and whether back and forward go anywhere. If `nav.go` names a route that doesn't parse, a view that isn't registered or a parameter its view doesn't list, then the kernel shall answer a problem and leave the history unchanged. The navigation commands shall work through the app boundary's plain-data messages.

## Examples

- Given `{ view: "inbox", params: { item: "run 7", filter: "open" } }`, when it is formatted, then the text is `inbox?filter=open&item=run%207`, and parsing that text gives the route back.
- Given `inbox?item=a&item=b`, when it is parsed, then the answer is the problem `duplicate-param`; given `?item=a`, then `empty-view`.
- Given a table holding `inbox`, when `inbox` is added again, then the table refuses it.
- Given `nav.go inbox`, then `nav.go inbox?item=a`, then `nav.back`, when `nav.current` is sent, then the route is `inbox` and forward goes to `inbox?item=a`.
- Given `nav.go inbox`, then `nav.go library`, then `nav.back`, when `nav.go inbox?item=a` is sent with `replace`, then the route is `inbox?item=a` and forward still goes to `library`.
- Given a history of 100 routes, when one more is added, then the oldest is dropped and the newest is shown.
- Given no view `settings`, when `nav.go settings` is sent, then the reply is `ok: true` with the result `{ ok: false, error: { kind: "unknown-view", … } }` and the route shown is unchanged.
