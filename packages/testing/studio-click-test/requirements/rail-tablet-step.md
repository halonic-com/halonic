# studio-click-test.rail-tablet-step

- Status: active
- Since: unreleased
- Source: HAL-22564, review of #7463: the click step for the rail's names at a tablet's width (`shell.rail-tablet`; HAL-20673 rail flows, line 45), whose screenshot is the rail's tablet capture

When the rail tablet step runs, the click test shall put Studio's window on the workspace with no Settings over it and make the window 768 × 800, a tablet's width with room for the names, then give the window its size back (`studio-click-test.wide-window`'s sizing). It shall pass when, within 5 seconds, the icon rail shows a name under an icon (`data-rail-name`), no entry on the rail is without one, and Settings shows its name. It shall run right before the More page step (`more-follows-rail`), whose steps after it keep their own order; the runner's screenshot after it is at the window's own size, 800 × 600 in the installed app, also a tablet's width. It shall fail as `NO_TABLET_WINDOW` when the window can't take a width from 600 up to 899px and a height over 576px (36em), as `NO_RAIL_NAMES` when the rail shows no names, as `ENTRY_WITHOUT_NAME` when an entry shows none, and as `NO_SETTINGS_NAME` when Settings shows none.

## Examples

- Given the demo open in an 800 × 600 window,
  when the step runs,
  then the window is 768 × 800 while it reads the rail, each entry and Settings show their names, the step passes, and the window is 800 × 600 again.
- Given a rail where Library shows no name under its icon,
  when the step runs,
  then it fails as `ENTRY_WITHOUT_NAME`.
