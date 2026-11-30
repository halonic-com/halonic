# shell.more-page

- Status: active
- Since: 0.1.0
- Source: HAL-1290 (T2, PR 14c); component specs 15.2 "The More page" (HAL-175); phone layout 2 (HAL-330); visual review kit T2-F11 (HAL-1115); HAL-12962; More follows the rail, rail flows line 44 (HAL-20673, HAL-21422)

Where the Studio shows the phone layout and the app has a workspace picker, the More page shall show the workspace switcher as its first row, a button named with the workspace's name followed by "Change workspace" and described by its whole folder, and shall pass a tap on it on. A folder too long for the row shall be cut in the middle as in the sidebar's switcher, so its end stays. Where the app has no workspace picker, the page shall show no switcher row. Where a header badge is given, the page shall show it on its own line under the switcher row. The page shall then list the places that live under More, Agents, Workflows, Routines, Library and Changes, in that order and only where a feature added them, each with its icon and a chevron, and a place with a count shall show the count in place of the chevron. When a listed place is tapped, the shell shall pass that place on. Where the page is given the rail's entries the open folder shows (`shell.rail-entries`), as the Studio window gives them, the page shall list those in place of the places: each shown entry the bottom navigation doesn't have, so none of Home, Messenger, Inbox and Runs, that opens a page, in the rail's order, each with the entry's own name and icon and a chevron, or the count of the place it opens in place of the chevron, so More follows the rail's rules for the open folder and a place an entry holds, such as Agents in Library, is reached through that entry's page. Of the places the page shall then list only those no rail entry holds, shown or hidden for the open folder, after the entries, as the list column beside the rail keeps them, so no place is out of reach. When a listed entry is tapped, the shell shall pass that entry on, and the Studio window shall open its page above the More page. The page shall end with the line "Editing workflows is easier on a computer.", or, in the desktop app, "Editing workflows is easier in a wider window.", and shall have an `h1` "More" for screen readers.

## Examples

- Given the workspace "Acme" in "~/Work/acme",
  when the More page renders,
  then its first control is a button named "Workspace: Acme. Change workspace", described by "~/Work/acme", showing "Acme" over "~/Work/acme".
- Given the places Home, Inbox, Workflows, Runs, Agents and Changes added,
  when the More page renders,
  then it lists Agents, Workflows and Changes, in that order.
- Given Changes with 4 to review,
  when the More page renders,
  then the Changes row shows the count 4 and no chevron.
- Given the More page,
  when the user taps Workflows,
  then the shell is told "workflows".
- Given the rail shows Home, Code, Library, Messenger, Inbox, Runs, Changes and Settings, and the places Agents and Workflows are added,
  when the More page renders with the rail's entries and the window's Settings,
  then it lists Code, Library, Changes and Settings, in that order.
- Given a code folder without items, whose rail shows Home, Changes and Settings,
  when the More page renders,
  then it lists Changes and Settings, and no Library.
- Given the rail's entries and no feature added Library's, so no entry holds Agents,
  when the More page renders,
  then Agents is listed after the rail's entries.
- Given the More page with the rail's entries,
  when the user taps Library,
  then the shell is told Library's entry, and the Studio window shows Library's page with Back to More.
- Given the sample workspace's header badge,
  when the More page renders,
  then the badge shows under the switcher row, outside its button.
- Given only Home added,
  when the More page renders,
  then it shows the switcher row and the footer line, and no list.
- Given no workspace picker,
  when the More page renders,
  then it shows no switcher row, and still shows its `h1` and the footer line.
- Given the desktop app in a window as narrow as a phone,
  when the More page renders,
  then it ends with the line "Editing workflows is easier in a wider window.".
