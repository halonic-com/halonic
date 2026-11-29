# shell.rail-count

- Status: active
- Since: unreleased
- Source: HAL-21413, from the flow check on HAL-21406 (item 1); HAL-20673 rail flows, lines 28 and 36, revision 2

While at least one Inbox item waits, as the open folder's facts count them (`shell.rail-entries`), the icon rail shall show that number as the Inbox entry's count and shall name the entry with its name and the count for screen readers, such as "Inbox, 2 waiting". While no Inbox item waits, the Inbox entry shall show no count and keep its name alone. The rail shall show the waiting count on no other entry, Home included, since Inbox shows it. When the facts' count changes, the rail shall show the new count.

## Examples

- Given facts where 2 Inbox items wait,
  when the rail is shown,
  then Inbox shows the count 2 and is named "Inbox, 2 waiting", and Home and Library show no count.
- Given facts where no Inbox item waits,
  when the rail is shown,
  then Inbox shows no count and is named "Inbox".
