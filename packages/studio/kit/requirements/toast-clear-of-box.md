# kit.toast-clear-of-box

- Status: active
- Since: unreleased
- Source: HAL-22601 (finding 6 of Noah's look check of 0.2.1 on HAL-22563, routed on HAL-22593); plan approved on HAL-22601

When a part keeps an element clear of toasts with `useToastClearOf`, such as a message box, while a toast shows on desktop, the `ToastRegion` shall sit 8px above the highest top among those elements, and shall follow them when they or its wrapper change size. When no such element is mounted, no toast shows, or the toast would already sit clear of them, it shall stay where `kit.toast` places it. In the phone layout its place shall follow `kit.toast` and `kit.toast-clear-of-focus` alone. What a toast says and how long it stays shall not change.

## Examples

- Given a window 820 × 700 with a message box whose top is 588px from the top,
  when a toast shows,
  then the region's bottom sits 120px above the wrapper's bottom and the toast covers no part of Send.
- Given that toast shown,
  when the message box unmounts,
  then the region goes back to 16px from the bottom.
