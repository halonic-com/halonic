# shell.rail-entry-appears

- Status: active
- Since: unreleased
- Source: HAL-21422; HAL-20673 rail flows, line 9; flow check item 10 (HAL-21406)

When an entry is added to the icon rail after the rail was first drawn, as Code is once the open folder has a code folder inside, the shell shall fade it in over the kit's base time with the ease for things that appear, changing its opacity alone, so the entries below take their place at once and nothing slides. The shell shall draw the entries of the rail's first draw without a fade, so an opened folder shows its rail at once. When an entry appears, the shell shall leave the selection, and with it the white dot, on the entry it was on, and the focus on the element that had it. An entry that left the rail and comes back shall fade in again. Where the person asked for reduced motion, the entry shall be there at once, with no fade.

## Examples

- Given the rail shows Home, Inbox and Changes,
  when the rail is first drawn,
  then no entry fades.
- Given that rail, with the focus on Inbox and Home selected,
  when Code appears between Home and Inbox,
  then Code alone fades in, Home is still selected and Inbox still has the focus.
- Given Code faded in,
  when Changes appears too,
  then Code's fade doesn't start again.
- Given the person asked for reduced motion,
  when Code appears,
  then it is there at once.
