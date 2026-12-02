# kit.setup-steps-mark

- Status: active
- Since: unreleased
- Source: HAL-22800; post-merge design check HAL-22796 (the circle's look decided as the component's spec): a lone setup row that's an offer shows a plus, not a step number "1"

When a step of the kit's `SetupSteps` that isn't done has the `mark` `plus`, its circle shall hold the kit's plus icon at `size-icon-sm` in place of a number, with the outline and colours its circle would have with a number: `border-strong` and `fg-muted`, or `running` while its `check` runs (`kit.setup-steps-check`). A marked step shall take no number, so the steps without a mark shall be numbered by their place among themselves, counting from 1. A check's problem shall still draw its "!" and a done step its tick in place of the mark. The rest of the row (title, hint, chevron, label, hover, press and `onOpen`) shall be as for a step without a mark.

## Examples

- Given one step "Add an agent to this folder" with the mark `plus`,
  when the steps render,
  then its circle shows a plus and no "1", outlined in `border-strong`, and the row keeps its chevron.
- Given three steps without a mark,
  when the steps render,
  then their circles show 1, 2 and 3.
- Given a marked step followed by two steps without a mark,
  when the steps render,
  then the circles show the plus, 1 and 2.
- Given a marked step whose check is `checking`,
  when the steps render,
  then its circle shows the plus in `running`.
