# studio.served-notices

- Status: active
- Since: unreleased
- Source: HAL-17819 (flow-inbox 8.1, Notices on the phone; follow-up to HAL-12744); `server.notice-runs`

The served Studio's Inbox shall show the Notices the desktop app shows, failed routine runs and budget stops, in the desktop's words, reading the runs, names, monthly budget and this month's spend from `GET /api/notice-runs` through the page's own address and session. It reads the list again every 10 s while the Inbox shows it and when the page's window comes to the front. A dismissal is kept in the page's own storage. A computer that answers 404, on a Halonic from before the list, has no notices, so the section stays hidden. A list that can't be read otherwise shows the Notices section's own error, in the words the desktop uses when the engine isn't answering. Because the served Studio has no run pages and no workspace settings, its Inbox offers no **Open run** and no **Change budget**.

## Examples

- Given the computer lists a failed run of the routine Morning digest and a monthly budget of €50 with €50 spent, when the phone opens the Inbox, then Notices shows "Morning digest failed at …" and "This month's estimated spend reached its budget of €50.00. …", with no **Open run** or **Change budget** button.
- Given the computer's notices list answers 500, then the Notices section says the computer isn't answering, and Needs you stays as it is.
- Given a list whose `runs` isn't a list of ended runs, then the Notices section shows its error rather than a list with a row missing.
