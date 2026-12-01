# shell.rail-tablet

- Status: active
- Since: unreleased
- Source: HAL-22564; HAL-20673 rail flows, line 45; design check HAL-22562

Where the window is a tablet's width, from the phone layout's width (`PHONE_MAX_WIDTH`, 600px) up to the wide window's (`WIDE_MIN_WIDTH`, 900px), the icon rail shall show each entry's name under its icon, Settings included, in the text colour for the selected entry and muted for the others. The shown name shall be hidden from screen readers, since the button already has it as its name. Where the window is as wide as the wide window or wider, and in the phone layout, the rail shall show no names under its icons. When the window is resized across those widths, the rail shall show or hide the names without a reload.

## Examples

- Given a window 768px wide,
  when the rail shows Home, Library and Inbox with Home selected,
  then "Home", "Library" and "Inbox" show under their icons, Home's in the text colour.
- Given a window 1280px wide,
  when the rail is shown,
  then no name shows under an icon.
- Given a window 1280px wide,
  when the person narrows it to 768px,
  then the names show under the icons.
