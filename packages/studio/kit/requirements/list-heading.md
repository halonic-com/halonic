# kit.list-heading

- Status: active
- Since: 0.1.0
- Source: HAL-1289; base component specs 18.3 and 23 A10; the look check of #6910 (HAL-20951, HAL-20958): the `end` layout for a count chip

The kit's `ListHeading` shall render a group's name as a heading, level 2 unless `headingLevel` says otherwise, in `text-label`, capitals drawn by CSS, and `fg-muted`, padded 16px 16px 4px. When it has a `detail`, the `inline` layout shall put the detail after a "·" that screen readers hear as a comma, move it onto its own line when the two don't fit, and wrap it within that line rather than cut it; the `stacked` layout shall put the name over the detail with no "·" and a comma for screen readers; the `end` layout, for a chip such as a count, shall keep the detail at the end of the name's line with no "·" and a comma for screen readers, and wrap the name rather than cut it; the name shall keep at least 60% of the line, and when the detail doesn't fit beside that, the detail shall move to its own line under the name, at the start. The name may be cut with an ellipsis, except in the `end` layout; the detail shall never be. It shall take an `id`, so a list it names can point `aria-labelledby` at it.

## Examples

- Given `<ListHeading name="Acme" detail="Workspace settings" />`,
  when it renders,
  then it is an `<h2>` that shows "ACME · WORKSPACE SETTINGS" and is read as "Acme, Workspace settings".
- Given the same heading with `layout="stacked"`,
  when it renders,
  then the name and the detail are on two lines, with no "·".
- Given `<ListHeading name="Since your last version" detail={<span>3 items</span>} layout="end" />`,
  when it renders in a column wide enough for both,
  then "3 items" is at the end of the heading's line with no "·", and it is read as "Since your last version, 3 items".
- Given the same heading in a column too narrow for the chip beside 60% of the line,
  when it renders,
  then "3 items" is on its own line under the name, at the start, and the name wraps rather than being cut.
