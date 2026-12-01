# shell.rail-entry-announce

- Status: active
- Since: unreleased
- Source: HAL-22564; HAL-20673 rail flows, line 10; the board's wording pick 7 on the recommendation; design check HAL-22562; review of #7463

When entries are added to the icon rail after the rail was first drawn, as Code is once a code folder is made inside the folder, or Library, Messenger, Inbox and Runs once the folder's first item is made, the shell shall have the announcer say their names, in rail order, joined with commas and a last "and", followed by "are now in the sidebar." ("is now in the sidebar." for one entry), so a screen reader user learns the rail grew. The shell shall announce nothing for the entries of the rail's first draw, nor when an entry leaves the rail. While the folder's facts haven't had their first full reading (`FolderFactsSource.settled` is false), as while the app still lists the folder's paths, the shell shall announce nothing, and shall take the entries shown when that reading comes as the rail's first, since they were the folder's all along. The shell shall name only entries whose rule holds for the folder's facts, not an entry the rail shows only because the active tab is in it.

## Examples

- Given the rail shows Home, Code and Changes,
  when the rail is first drawn,
  then the announcer says nothing.
- Given that rail,
  when the folder's first item is made and Library, Messenger, Inbox and Runs appear,
  then the announcer says "Library, Messenger, Inbox and Runs are now in the sidebar."
- Given the rail shows Home, Inbox and Changes,
  when Code appears,
  then the announcer says "Code is now in the sidebar."
- Given the rail shows Home, Code and Inbox,
  when Code leaves the rail,
  then the announcer says nothing.
- Given a folder with a code folder inside is opened, and the app finds it only after the rail is drawn,
  when Code appears,
  then the announcer says nothing.
- Given a folder without a code folder inside,
  when a file tab is opened and the rail keeps Code for it,
  then the announcer says nothing.
