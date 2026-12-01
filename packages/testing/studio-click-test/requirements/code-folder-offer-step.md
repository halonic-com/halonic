# studio-click-test.code-folder-offer-step

- Status: draft
- Since: unreleased
- Source: HAL-22574: the click step for Get set up's offer in a code folder without items (`first-run.code-folder-offer`, `shell.home-open-chat`; HAL-22568 plan decision 7; HAL-20673 rail flows, line 18)

When the code folder offer step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), click Home on the icon rail, and wait up to 30 seconds for Get set up's row **Add an agent to this folder**, and open it. It shall then wait up to 30 seconds for a new chat in Home's content pane, and read the text in that chat's box. It shall pass when the box holds "Add an agent to this folder". It shall run last, right after the code folder step (`studio-click-test.code-folder-open-step`), on the code folder without items that step leaves open. It shall fail as `NO_HOME_IN_RAIL` when it can't click Home, as `NO_OFFER` when Get set up doesn't show the row, as `NO_CHAT` when no new chat opens in Home's content pane, and as `BOX_NOT_FILLED`, saying what the box holds, when it holds other text.

## Examples

- Given Studio has Acme's code folder without items open,
  when the step runs,
  then Home's Get set up shows "Add an agent to this folder", a new chat opens in Home's pane with those words in its box, and the step passes.
- Given Get set up shows the three steps instead,
  then the step fails as `NO_OFFER`.
- Given the list of steps,
  then this step is the last one, right after the code folder step.
