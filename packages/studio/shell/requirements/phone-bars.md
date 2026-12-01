# shell.phone-bars

- Status: active
- Since: 0.1.0
- Source: HAL-1290 (T2); HAL-14489 (PT2); HAL-12665; short phones, look check of 0.2.1 (HAL-22563, HAL-22592); component specs 0.2, 15.1 and 15.2 (HAL-175); phone layout (HAL-330); visual review kit T2-F11, F13 and F14 (HAL-1115); Messenger in the bottom navigation, rail flows line 43 (HAL-20673, HAL-21265)

While the window is narrower than `PHONE_MAX_WIDTH`, the frame shall show the phone's top bar above the page and, while it is given one, the bottom navigation below the page, with the engine's line between the top bar and the page, then, while the save note is a problem or a header badge shows, the notice strip (`shell.save-note`, `shell.phone-notice-badges`).

The top bar, `PhoneTopBar`, shall be at least 56px high plus the top safe area, with a line below it. Where it is given a way back, it shall show a 48px icon button named "Back" at its left, and none at the top of a place. It shall show its title after that, left aligned, on up to two lines, ending in "…" when the title doesn't fit in two, and its actions at the right.

The bottom navigation, `BottomNavigation`, shall be a `nav` named "Places", at least 56px high plus the bottom safe area, with a line above it. It shall show Home, Messenger, Inbox and Runs, in that order, then More, always, each sharing the width equally as a link with a 20px icon over its name, shown as text. Home, Inbox and Runs shall show where the features added them. Messenger shall show while its rail entry shows for the open folder (`shell.rail-entries`) and opens Messenger's page, with the entry's own name and icon, so the bar never has an item that opens nothing. The place the user is in shall be `aria-current="page"`, with the filled icon on the halo pill; the others shall show the outline icon. Inbox shall show its count beside the icon, inside the pill, and Runs the still running dot at the icon's corner, and each link shall be named with the signal after the place's name, as the sidebar says it. When an item is tapped, the shell shall pass its place on.

The top bar and the bottom navigation shall stay on screen while only the page between them scrolls, in a window of any height above 25em (400px at the default text size), a 568px phone included. While the window is 25em high or less (`cramped`), the bars would leave the page too little room, so the frame shall scroll the top bar, the page and the bottom navigation as one column, with the page still filling the room between the bars when it is shorter than the window.

## Examples

- Given a window 400px wide with a top bar "Inbox" and the bottom navigation,
  when the frame renders,
  then the top bar comes first, then the page in `main`, then the bottom navigation.
- Given the top bar "Support reply" with a way back,
  when it renders,
  then it shows a button named "Back" before the title, and pressing it goes back.
- Given the top bar "Openstaande vragen over de offerte" with a way back in a window 195px wide,
  when it renders,
  then the title wraps to a second line and ends in "…" only if it doesn't fit in two.
- Given the top bar "Inbox" at the top of a place,
  when it renders,
  then there's no Back button.
- Given the places Home, Inbox with 3 waiting, and Runs with 1 running, and the user in Inbox,
  when the bottom navigation renders,
  then it shows the links "Home", "Inbox, 3 waiting", "Runs, 1 running" and "More", in that order, and only "Inbox" is the current page with the filled icon.
- Given only Home added,
  when the bottom navigation renders,
  then it shows Home and More.
- Given the places Home, Inbox and Runs, and a Messenger rail entry that opens Messenger's page,
  when the bottom navigation renders,
  then it shows the links Home, Messenger, Inbox, Runs and More, in that order, each with its name as text under its icon.
- Given a Messenger rail entry from a feature that gives it no page to open,
  when the bottom navigation renders,
  then it shows no Messenger link.
- Given the user in Inbox,
  when they tap Messenger,
  then the shell is told "messenger".
- Given the user in Inbox,
  when they tap Runs,
  then the shell is told "runs".
- Given a window 320 × 568 with the bottom navigation and a long page,
  when the user scrolls the page,
  then the top bar stays at the window's top and the bottom navigation's bottom edge at the window's bottom.
- Given a window 320 × 380 with the bottom navigation and a long page,
  when the user scrolls,
  then the top bar, the page and the bottom navigation scroll as one column.
