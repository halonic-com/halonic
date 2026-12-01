# shell.phone-shortcut

- Status: active
- Since: unreleased
- Source: HAL-22567; HAL-20673 rail flows, line 46 (board pick 6, option A); the own windows in `shell.rail-entry-window`

Where Halonic is served to a browser, when the page's address names one of the served Studio's sub-apps with `?app=<id>` (`home`, `code`, `library`, `messenger`, `inbox`, `runs` or `changes`), the served Studio shall show that sub-app's view alone, as its own window shows it on the desktop (`shell.rail-entry-window`): the focused app its feature added, else the rail entry's page, without the rail, the bottom bar, tabs or status bar, titled as a focused app is. A person can then keep the address as a shortcut on the phone's Home Screen.

When the address has no `?app=`, or names Settings or a sub-app the served Studio doesn't have, the served Studio shall show today's layout.

When a sub-app shown alone asks for Studio, through its "Open Halonic" button or a page of another sub-app, the served Studio shall open its normal address in the same tab.

## Examples

- Given Halonic served on Acme,
  when the person opens `/?app=inbox` on a phone,
  then the page shows the Inbox alone, titled "Inbox · Acme · Halonic Inbox", with no bottom bar.
- Given Halonic served on Acme,
  when the person opens `/?app=home`,
  then the page shows Home alone, with no rail and no bottom bar.
- Given Halonic served on Acme, which has no Messenger,
  when the person opens `/?app=messenger`,
  then the page shows today's layout.
- Given Halonic served on Acme,
  when the person opens `/`,
  then the page shows today's layout, with the rail or the bottom bar.
