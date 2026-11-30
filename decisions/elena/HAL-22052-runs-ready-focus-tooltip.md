# Decision: Getting runs ready… becomes a Tab stop with the kit's tooltip

- Approval: HAL-22052 (the accessibility check of HAL-22048)
- Kind: user-visible

`shell.runs-ready-item` said the item has no Tab stop and explains itself in a tooltip. The tooltip
was a native `title`, which shows only on mouse hover, so a sighted keyboard user could never read
it (WCAG 2.1.1, 1.4.13). The item is now a Tab stop with the kit's tooltip, which shows on hover and
on keyboard focus and hides on Escape, and which also describes the item for a screen reader. The
ready announcement gains its full stop, as the shell's other announcements have. No new wording.

## Covers

- shell.runs-ready-item
