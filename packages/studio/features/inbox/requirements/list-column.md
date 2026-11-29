# inbox.list-column

- Status: active
- Since: unreleased
- Source: HAL-20731; build plan HAL-20617, phases P3 and P5; `inbox.narrow-window`; one list column per place, HAL-21050 and HAL-21061

Where the window draws the Inbox's list in its own list column (`shell.rail-frame`, from 900px in Studio's window), that list column shall hold the list, with its title "Inbox" as an `h2`, New request, Needs you, Notices and Done, and the Inbox's page shall be the open item alone, under the page's one `h1` "Inbox", which only screen readers read, so the window shows one list column. The list column and the page shall share what is open, which the window keeps for the tab.

- A row picked in the list column shall open in the page, with focus on its card, and be the current row; one of the Inbox's own items and an agent's row take each other's place.
- Closing the open item from the page shall put focus back on its row in the list column.
- New request in the list column shall show the request form in the page, with focus on Message.
- What is open shall stay when the window crosses 900px, either way.
- What happens once in the Inbox shall happen once there too: how an agent's row ended is read out once, and J or K steps one row.

While the Inbox itself shows its list and the open item side by side, as in the Inbox's own window, the list column shall be 34 % of the page's width and at most 380px wide, and the content pane shall take the rest of the width. While the Inbox shows one pane at a time (`inbox.narrow-window`), the list shall fill the page.

## Examples

- Given the Inbox in Studio's 1280 × 800 window,
  then the window's list column holds the Inbox's list, at most 380px wide, and the page beside it is the open item alone: one list column between the rail and the content pane.
- Given the person picks "Approve this reply?" in the window's list column,
  then its card opens in the page with focus on its title, and its row is the current one.
- Given that card is open and the window becomes 640px wide and then 1280px again,
  then the card stays open both times.
- Given the Inbox in its own 1016 × 700 window, whose 8px frame leaves a 1000px page,
  then the list column is 340px wide beside the framed content pane.
- Given the Inbox in a 640 × 400 window,
  then the list fills the page.
