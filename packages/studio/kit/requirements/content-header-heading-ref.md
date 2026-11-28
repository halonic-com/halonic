# kit.content-header-heading-ref

- Status: active
- Since: unreleased
- Source: Code's pane moves the focus to the file's heading once the assistant's last change in it is decided (`files.code-pane-header`); HAL-21092

Where a `ContentHeader` is given a heading ref, it shall hand that ref its level-2 heading and let the heading take the focus from code but not from Tab. Where it is given a title hint, the heading shall show it as its tooltip. Without a heading ref, the heading shall not be focusable.

## Examples

- Given a heading ref,
  when the header renders and the screen focuses the ref,
  then the heading has the focus, and Tab skips it.
- Given the title "orders.ts" and the hint "src/checkout/orders.ts",
  when the header renders,
  then the heading reads "orders.ts" with the tooltip "src/checkout/orders.ts".
