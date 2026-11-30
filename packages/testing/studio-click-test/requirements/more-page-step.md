# studio-click-test.more-page-step

- Status: active
- Since: unreleased
- Source: HAL-21422: the click step for `shell.more-page`, More follows the rail (HAL-20673 rail flows, line 44)

When the More page step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), put it on the workspace with no Settings over it, and read which of Code, Library and Changes the icon rail shows, by each button's name with or without a count. It shall then make the window 480 × 800, as narrow as a phone, tap More in the bottom navigation named "Places", and wait up to 10 seconds for the list named "More". The step shall pass when that list's rows are the entries it read on the rail, in the rail's order, then Settings, and no other row, and shall give the window its size back whatever it found. It shall fail as `NO_RAIL_ENTRIES` when the rail shows none of the three, as `NO_PHONE_WINDOW` when the window stays 600px wide or wider, as `NO_MORE_TAB` when the narrow window shows no More tab, as `NO_MORE_PAGE` when the tab shows no More list, and as `MORE_NOT_AS_RAIL` when the list has another number of rows or a row out of the rail's order, with the order the rail gives in its note.

## Examples

- Given the demo, whose rail shows Code, Library and Changes,
  when the step runs,
  then More lists Code, Library, Changes and Settings, the step passes, and the window is 800 × 600 again.
- Given a rail without Code,
  when More lists Library, Changes and Settings,
  then the step passes.
- Given More still lists Agents and Workflows before Library,
  then the step fails as `MORE_NOT_AS_RAIL`, and the window gets its size back.
- Given More lists Library before Code,
  then the step fails as `MORE_NOT_AS_RAIL`, naming row 1.
- Given a window that can't be made narrower than 600px,
  then the step fails as `NO_PHONE_WINDOW`.
