# inbox.list-header

- Status: active
- Since: unreleased
- Source: Noah's design check of Runs and Inbox (HAL-21867, finding 7) and Sofia's UX check (HAL-21684, gaps X1 and I1): the two list columns had different heads; the list header recipe in `COMPONENTS.md` (HAL-20672); built on HAL-22137

Where the Inbox shows its list's title, it shall head the list with the kit's list column header (`kit.list-column-header`), the same bar as over the Runs list: "Inbox" as its title, an `h1`, or an `h2` in the window's list column (`inbox.list-column`), with **New request** at the end of the bar while the open item shows beside the list. With one pane at a time, **New request** shall stay a row under the header. On a phone, whose top bar says "Inbox", the title shall stay for screen readers only, with no bar, except in the Inbox shown alone on the served page, which has no top bar and keeps the bar (`shell.phone-shortcut`).

## Examples

- Given the Inbox in a 1280 × 800 window with a workflow that takes requests,
  when it shows,
  then its list starts with a 64px bar with "Inbox" in `text-list-title` and the **New request** button at the bar's end.
- Given the Inbox in a 640 × 400 window,
  when it shows,
  then the bar holds "Inbox" alone and **New request** is a row under it.
- Given the Inbox in Studio's window on a phone,
  when it shows,
  then there is no bar and the heading "Inbox" is read by screen readers only.
