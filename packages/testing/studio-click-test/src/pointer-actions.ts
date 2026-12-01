// The W3C actions for a click WebDriver's own element click can't make: one with a key held, or
// one with another mouse button.

/** The W3C name of an element reference, which a pointer move takes as its origin. */
const elementKey = "element-6066-11e4-a52e-4f735466cecf";

/** Which click {@link clickActions} makes. */
export interface ClickKind {
  /**
   * The mouse button: 0 is the main one, 1 the middle one, which a page hears as `auxclick`, and
   * 2 the right one, which a page hears as `contextmenu`.
   */
  readonly button: 0 | 1 | 2;
  /** The W3C values of the keys held down around the click, such as Ctrl's. */
  readonly heldKeys: readonly string[];
}

/** A tick in which a source does nothing, while the other source acts. */
const pause = { type: "pause", duration: 0 } as const;

/**
 * One click on the element with this WebDriver id, as the body of a `POST /actions`: the held
 * keys go down, the pointer moves onto the element's middle and presses and lets go of the
 * button, and the keys come up in reverse order. The keyboard and the mouse act tick by tick, so
 * each pauses while the other acts; without held keys the mouse acts alone. The element has to be
 * in view: a pointer action doesn't scroll to it, as an element click does.
 */
export function clickActions(element: string, click: ClickKind) {
  const keysDown = click.heldKeys.map((value) => ({ type: "keyDown", value }));
  const keysUp = [...click.heldKeys].reverse().map((value) => ({ type: "keyUp", value }));
  const press = [
    // msedgedriver attached through debuggerAddress may speak the older JSON Wire names (see
    // `readElement` in webdriver.ts), so the element goes under both.
    {
      type: "pointerMove",
      origin: { [elementKey]: element, ELEMENT: element },
      x: 0,
      y: 0,
      duration: 0,
    },
    { type: "pointerDown", button: click.button },
    { type: "pointerUp", button: click.button },
  ];
  const mouse = {
    type: "pointer",
    id: "mouse",
    parameters: { pointerType: "mouse" },
    actions: [...keysDown.map(() => pause), ...press, ...keysUp.map(() => pause)],
  };
  if (click.heldKeys.length === 0) return { actions: [mouse] };
  const keyboard = {
    type: "key",
    id: "keyboard",
    actions: [...keysDown, ...press.map(() => pause), ...keysUp],
  };
  return { actions: [keyboard, mouse] };
}
