# studio.page-ipc

- Status: active
- Since: unreleased
- Source: HAL-19893 (follow-up from HAL-19757, where the feedback crop arrived as a list of numbers)

The content security policy the desktop shell gives the app's pages shall say exactly
`connect-src 'self' ipc: http://ipc.localhost`, so the pages reach the shell over Tauri's IPC
protocol, whose raw-byte answers arrive as bytes, and reach nothing else on the network.

## Examples

- Given the desktop app,
  when its shell serves the Studio page,
  then the content security policy says `connect-src 'self' ipc: http://ipc.localhost`.
- Given that policy,
  when a page fetches from `https://example.com`,
  then the browser refuses the request.
