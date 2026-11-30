# kit.phone-tab-bar-count-cap

- Status: draft
- Since: unreleased
- Source: HAL-20667 (Noah's re-check on HAL-20664 of HAL-19399 G13); the cap the rail button uses (`kit.rail-button-count-cap`)

When a `PhoneTabBar` tab's count is above 99, the tab shall show "99+" after its icon, inside the pill, and a screen reader shall still hear the count's own words after the tab's name. A count wider than two digits, or one after a warning mark, shall grow away from the icon, and the pill shall grow for that tab only, keeping 6px between its edges and the icon and count; a pill shall still never be wider than its tab.

## Examples

- Given an Inbox tab with a count of 120 named "120 waiting",
  when the bar renders,
  then the tab shows "99+" and is named "Inbox, 120 waiting".
- Given a count of 99,
  when the bar renders,
  then the tab shows "99" in the icon's 20px box and its pill stays 56px.
- Given five tabs with counts in a window 195px wide,
  when the bar is laid out,
  then every pill fits inside its tab and nothing scrolls sideways.
