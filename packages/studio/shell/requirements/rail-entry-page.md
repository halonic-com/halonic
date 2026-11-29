# shell.rail-entry-page

- Status: active
- Since: unreleased
- Source: HAL-21389 (part of HAL-20617; the plan is approved on the task); one list column per page, HAL-21050

The shell shall let a rail entry bring a page for a key of its own, through `page` on the entry a feature adds with `rail.add`, for a sub-app that is no sidebar place, such as Messenger. When a tab or the phone shows the key the entry opens, the Studio window shall draw that page, with the Loading state while its view loads (`shell.view-loading-state`), and give it the context of the feature that added the entry. The window shall keep drawing the page while the entry's rule no longer holds for the open folder. Where the page brings its own list column, the window shall draw that list in its list column in place of the places, on the desktop from a window 900px wide, and tell the page so; under 900px and on a phone the page shall draw its own list. The shell shall keep which item is open in the page for each tab, shared by the list column and the page, as it does for a place (`shell.rail-frame`). While the window shows the phone layout, the shell shall keep the rail entry of the page the phone shows, in place of the active tab's (`shell.rail-entries`), so the phone's tab for that page never disappears under the person. If a feature gives an entry a page but no key to open, gives it a page at a sidebar place, or two entries bring a page at the same key, then the shell shall throw a `ShellError` that names the feature or features.

## Examples

- Given _messenger_ adds Messenger with a page at the key `messenger`,
  when a tab opens `messenger`,
  then the window draws that page with _messenger_'s context.
- Given that page brings its own list column and the window is 1280px wide,
  when the active tab shows `messenger`,
  then the window's list column shows the page's list in place of the places, and the page draws no list.
- Given the same page and a window 800px wide,
  when the active tab shows `messenger`,
  then the page draws its own list and the Places drawer keeps the places.
- Given a row is picked in the window's list column,
  when the page reads the open item,
  then it is that row's.
- Given a phone shows Messenger's page and the folder's facts change so that Messenger's rule no longer holds,
  when the bottom navigation is read,
  then Messenger's tab is still there.
- Given a feature gives the Messenger entry a page and no `opens`,
  when the shell is created,
  then a `ShellError` names the feature and the entry.
- Given a feature gives the Inbox entry a page at `inbox`, a sidebar place,
  when the shell is created,
  then a `ShellError` names the feature and says the place draws its own page.
- Given _messenger_ and _code_ both bring a page at `chat`,
  when the shell is created,
  then a `ShellError` names both.
