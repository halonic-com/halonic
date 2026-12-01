# shell.rail-tablet

- Status: active
- Since: unreleased
- Source: HAL-22564; HAL-20673 rail flows, line 45; design check HAL-22562; review of #7463

Where the window is a tablet's width, from the phone layout's width (`PHONE_MAX_WIDTH`, 600px) up to the wide window's (`WIDE_MIN_WIDTH`, 900px), the icon rail shall show each entry's name under its icon, Settings included, in the text colour for the selected entry and muted for the others. The shown name shall be hidden from screen readers, since the button already has it as its name, and a tap or click on it shall act as one on its icon does. Where the window is as wide as the wide window or wider, the rail shall show no names under its icons; the phone layout has no rail. Where the window is the kit's `short` height or lower (36em), the rail shall show no names, so its entries and Settings stay inside the window. When the window is resized across those sizes, the rail shall show or hide the names without a reload.

## Examples

- Given a window 768px wide and 800px high,
  when the rail shows Home, Library and Inbox with Home selected,
  then "Home", "Library" and "Inbox" show under their icons, Home's in the text colour.
- Given that window,
  when the person clicks the name "Library",
  then Library opens, as a click on its icon does.
- Given a window 1280px wide,
  when the rail is shown,
  then no name shows under an icon.
- Given a window 1280px wide,
  when the person narrows it to 768px,
  then the names show under the icons.
- Given a window 640px wide and 400px high, as 200 % zoom on a 1280 × 800 screen gives,
  when the rail is shown,
  then no name shows under an icon, and Settings stays inside the window.
