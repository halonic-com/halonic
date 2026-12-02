# shell.phone-shortcut

- Status: active
- Since: unreleased
- Source: HAL-22567; HAL-22750; HAL-20673 rail flows, line 46 (board pick 6, option A); the own windows in `shell.rail-entry-window`

Where Halonic is served to a browser, when the page's address names one of the served Studio's sub-apps with `?app=<id>` (`home`, `code`, `library`, `messenger`, `inbox`, `runs` or `changes`), the served Studio shall show that sub-app's view alone, as its own window shows it on the desktop (`shell.rail-entry-window`): the focused app its feature added, else the rail entry's page, without the rail, the bottom bar, tabs or status bar, titled as a focused app is. A person can then keep the address as a shortcut on the phone's Home Screen.

When the address has no `?app=`, or names Settings or a sub-app the served Studio doesn't have, the served Studio shall show today's layout.

When a sub-app shown alone opens a page of another sub-app, the served Studio shall open its normal address in the same tab, with that page open, as Studio's window opens it on the desktop.

While a sub-app is shown alone on a phone (narrower than 600px), the served Studio shall draw it edge to edge on one ground, with no frame round it and no edge or rounded corners on its panels, as today's phone layout does; Home and the Inbox's list shown alone shall show their own heading there, since no top bar names them. The desktop app's own windows keep their frame at every width.

While a sub-app is shown alone, its pages shall run as the served page does, on a phone or in a computer's browser, as they do in today's layout (`studio.served-inbox-trust`, `shell.page-unreachable`).

## Examples

- Given Halonic served on Acme,
  when the person opens `/?app=inbox` on a phone,
  then the page shows the Inbox alone, titled "Inbox · Acme · Halonic Inbox", with no bottom bar.
- Given Halonic served on Acme,
  when the person opens `/?app=home`,
  then the page shows Home alone, with no rail and no bottom bar.
- Given Halonic served on Acme, with a reply waiting,
  when the person opens `/?app=inbox` on a phone 390px wide,
  then the Inbox runs edge to edge on one ground under its heading "Inbox".
- Given that Inbox,
  when the person taps the reply,
  then the open card runs edge to edge on the same ground, and its title reads "Approve this reply?" in full.
- Given Halonic served on Acme (the served Studio has no Messenger),
  when the person opens `/?app=messenger`,
  then the page shows today's layout.
- Given Halonic served on Acme,
  when the person opens `/`,
  then the page shows today's layout, with the rail or the bottom bar.
- Given Halonic served on Acme, with Home shown alone at `/?app=home`,
  when the person taps an item of Needs you,
  then the page goes to `/?open=inbox`, which shows today's layout with the Inbox open.
