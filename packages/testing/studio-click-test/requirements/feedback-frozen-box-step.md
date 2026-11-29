# studio-click-test.feedback-frozen-box-step

- Status: active
- Since: unreleased
- Source: HAL-21543, a follow-up from the security review of #7099 (HAL-21540)

When the feedback step has run on the connected Paperclip, and before Disconnect, needing Connect Paperclip, the click test shall check that the feedback overlay's box shows the still the shell took at the press (`feedback.overlay`): in a 1280 × 800 window on the demo, with no Settings over it, it first calls the shell's `show_main_window` from Halonic Inbox or Halonic Messenger when one is open, to give the main window the system's focus, as the feedback step does; then it clicks the sidebar's Help and waits for its menu to show. The step shall then press Ctrl+Shift+F, again every 2 seconds while no selection overlay shows, for at most 10 seconds, check that the Help menu has closed under the overlay, and drag the mouse from the menu's top left corner to its bottom right one, holding the button down. While the button is held, the step shall wait for the overlay's `[data-feedback-frozen]` canvas, and read the canvas's width and height and the still's, from its own call of `plugin:feedback|still`. The step shall pass when the canvas shows with the still's width and height, and Esc then takes the overlay away. The step shall press Esc once the overlay showed, pass or fail, with the button still held, and let the button go only once it has checked whether the overlay has gone: let go over an overlay Esc left open, the drag would select the box, which takes the overlay away too. The step shall fail with its own code, `NO_HELP_ROW`, `NO_HELP_MENU`, `NO_OVERLAY`, `MENU_STAYED_OPEN`, `NO_FROZEN_BOX`, `NO_STILL`, `STILL_SIZE_DIFFERS` or `OVERLAY_STAYED`, and the screen's last words. On `NO_FROZEN_BOX` the note says what the shell answered the step's own call for the still.

## Examples

- Given an overlay whose box shows no `[data-feedback-frozen]` while it is drawn,
  then the step fails as `NO_FROZEN_BOX`, with the shell's answer to its own call in the note.
- Given an overlay that Esc leaves open,
  then the step fails as `OVERLAY_STAYED`, and only then lets go of the button.
- Given a Help menu that stays open once the overlay shows,
  then the step fails as `MENU_STAYED_OPEN` and presses Esc.
- Given a canvas of 1280 × 800 and a still of 2560 × 1600,
  then the step fails as `STILL_SIZE_DIFFERS`.
- Given the shell refusing the step's own call for the still as `gone`,
  then the step fails as `NO_STILL`.
