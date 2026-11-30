# shell.home-sections

- Status: active
- Since: 0.1.0
- Source: HAL-1290 (T2, PR 8); design direction 3 (HAL-49); UX checklist part 1, 1.9 (HAL-1323); sections by the rail's rules, rail flows line 27 (HAL-20673, HAL-21422)

The shell shall let a feature add a section to Home only through the point `home.addCard`, naming one of Home's sections: Get set up, Needs you, Recent runs, Spend. The shell shall show Home with the `h1` "Home", then the sections features added in that order, whatever order the features registered in, and shall leave out a section no feature added. Where the window gives Home the rail's entries (`shell.rail-entries`), the shell shall show a section that comes from a rail entry only while the rail shows that entry: Needs you with Inbox, Recent runs with Runs, and Spend with Runs; the other sections come from no entry and don't depend on the rail. A section whose entry no feature added shall show, since no rule hides that entry. The shell shall give each section its heading from its own table, not from the feature, unless the card gives a heading of its own for the open workspace (`title`, such as "Try the sample" for Get set up in the Acme sample), and shall show each section as a region named by its heading, drawn by the card's view with the context of the feature that added it. When a card gives a signal, the section's heading shall show its words after the name as a place's count is shown, so a screen reader hears "Needs you, 1 waiting", and shall read it again whenever the card says it changed; at zero the heading shall show the name alone. If a feature adds a section that isn't one of these, or two features add the same section, then the shell shall throw a `ShellError` that names the feature or features.

## Examples

- Given _runs_ adds Recent runs and _inbox_ adds Needs you, registered in that order,
  when Home is shown,
  then its sections read Needs you, Recent runs.
- Given _runs_ adds Spend and Recent runs, registered in that order,
  when Home is shown,
  then Recent runs is first and Spend after it.
- Given no feature adds a card,
  when Home is shown,
  then it shows only the `h1` "Home".
- Given Get set up, Needs you, Recent runs and Spend added, and a code folder without items, whose rail shows neither Inbox nor Runs,
  when Home is shown,
  then it shows Get set up alone.
- Given that folder gets its first item, so the rail shows Inbox and Runs,
  when Home is shown,
  then Needs you, Recent runs and Spend show too.
- Given Needs you added and no feature added Inbox's rail entry,
  when Home is shown,
  then Needs you shows.
- Given a feature adds the section "news",
  when the shell is created,
  then a `ShellError` names the feature and lists Home's sections.
- Given _inbox_ and _approvals_ both add Needs you,
  when the shell is created,
  then a `ShellError` names both and says each section belongs to one feature.
- Given the card for Get set up gives the heading "Try the sample",
  when Home is shown,
  then the section's region and `h2` read "Try the sample".
