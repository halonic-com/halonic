# shell.home-open-chat

- Status: draft
- Since: unreleased
- Source: HAL-22574 (plan approved on the task); HAL-20673 rail flows, line 18

While a feature has set Home's view (`shell.home-view`) and the Studio doesn't show the phone layout, the shell shall give each of Home's sections in the content pane a way to open a chat there, which opens it as a chat picked in the list column does. Where the Studio shows the phone layout, or no feature has set Home's view, the shell shall give the sections no such way, so a section opens a chat the way it would without Home's pane.

## Examples

- Given _home_ sets Home's view, in a 1280px window,
  when a section opens the chat "asked",
  then the content pane shows "asked", as when its row is picked in the list column.
- Given the phone layout,
  when Home's sections are shown,
  then no section gets a way to open a chat in Home's pane.
