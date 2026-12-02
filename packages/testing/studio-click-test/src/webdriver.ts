// The few W3C WebDriver commands the click test needs, over fetch. msedgedriver
// speaks plain WebDriver, so a client library (and the browser downloads its
// install scripts bring) would add nothing but supply chain.

import { type ClickKind, clickActions } from "./pointer-actions.ts";

const elementKey = "element-6066-11e4-a52e-4f735466cecf";

/** The W3C key values for the keys that have no character of their own. */
export const keys = {
  tab: "\uE004",
  enter: "\uE007",
  escape: "\uE00C",
  end: "\uE010",
  shift: "\uE008",
  control: "\uE009",
  arrowLeft: "\uE012",
  f10: "\uE03A",
} as const;

/** A window's outer size, in CSS pixels. */
export interface WindowSize {
  readonly width: number;
  readonly height: number;
}

/** Where an element is drawn, in CSS pixels from the page's top left. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A point in the page, in CSS pixels from the viewport's top left. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** The element that has focus in a window, as a step that checks a focus ring reads it. */
export interface Focused {
  /** Its tag, such as `H1`. */
  readonly tag: string;
  /** The start of its text, for a failing step's note. */
  readonly text: string;
  /** Whether it is one code focuses: a heading with `tabindex="-1"`, or `data-code-focus`. */
  readonly codeFocused: boolean;
  /** Its computed `box-shadow`, which draws the kit's ring; `none` when it shows no ring. */
  readonly boxShadow: string;
}

/** One open WebDriver session on the installed Studio. */
export interface Driver {
  /** Clicks the first element the XPath finds; throws when none is shown. */
  click(xpath: string): Promise<void>;
  /**
   * Clicks the first element the XPath finds with Ctrl held, as a person does to open a rail
   * entry in a new tab. The element has to be in view: unlike {@link Driver.click}, this click
   * doesn't scroll to it.
   */
  ctrlClick(xpath: string): Promise<void>;
  /**
   * Clicks the first element the XPath finds with the mouse's middle button (button 1), which
   * the page hears as `auxclick`. The element has to be in view, as for {@link Driver.ctrlClick}.
   */
  middleClick(xpath: string): Promise<void>;
  /**
   * Clicks the first element the XPath finds with the mouse's right button (button 2), which the
   * page hears as `contextmenu`. The element has to be in view, as for {@link Driver.ctrlClick}.
   */
  rightClick(xpath: string): Promise<void>;
  /** Types text into the first element the XPath finds. */
  type(xpath: string, text: string): Promise<void>;
  /** Presses the keys together, as a shortcut, and lets them go in reverse order. */
  pressKeys(keys: readonly string[]): Promise<void>;
  /**
   * Presses the mouse's main button at `from` and moves it to `to`, and keeps it down, so a step
   * can read the page while a box is being drawn. {@link Driver.releaseDrag} or the next
   * {@link Driver.pressKeys} lets it go.
   */
  holdDrag(from: Point, to: Point): Promise<void>;
  /**
   * Presses the keys together and lets them go, as {@link Driver.pressKeys} does, but keeps a held
   * drag's button down: a step can then check what the keys did before the release lands.
   */
  pressKeysDuringDrag(keys: readonly string[]): Promise<void>;
  /** Lets go of everything still held, such as the button of a {@link Driver.holdDrag}. */
  releaseDrag(): Promise<void>;
  /** The value of an attribute of the first element the XPath finds, or null when it has none. */
  attribute(xpath: string, name: string): Promise<string | null>;
  /** The computed value of a CSS property of the first element the XPath finds, such as `rgb(…)`. */
  cssValue(xpath: string, property: string): Promise<string>;
  /** Where the first element the XPath finds is drawn. */
  rect(xpath: string): Promise<Rect>;
  /** The element that has focus in the current window, or undefined when the page itself has it. */
  focused(): Promise<Focused | undefined>;
  /** The visible text of the current window's page. */
  pageText(): Promise<string>;
  /** The current window's title, as the task bar shows it. */
  title(): Promise<string>;
  /** The current window's Tauri label, such as `main` or `inbox`, or "" when the page has none. */
  windowLabel(): Promise<string>;
  /**
   * Calls a shell command, such as `plugin:feedback|start`, from the current window's page and
   * resolves to its refusal, or "" when it answered: a failing step's note can then say why the
   * shell turned the page down, which the page itself only logs.
   */
  shellRefusal(command: string): Promise<string>;
  /** How many elements the XPath finds, shown or not. */
  count(xpath: string): Promise<number>;
  /**
   * Runs `script` in the current window's page (`/execute/async`) with `args`, and resolves to what
   * it passes the callback WebDriver adds as its last argument.
   */
  runAsync(script: string, args: readonly unknown[]): Promise<unknown>;
  /** A one-line summary of the page for a failing step: its size, focus, buttons and alerts. */
  describePage(): Promise<string>;
  /** A PNG of the current window. */
  screenshot(): Promise<Uint8Array>;
  /** The handles of every window the app has open. */
  windowHandles(): Promise<string[]>;
  /** Makes the window with this handle the current one. */
  switchToWindow(handle: string): Promise<void>;
  /** Closes the current window; the session goes on in the others. */
  closeWindow(): Promise<void>;
  /** The current window's outer size. */
  windowSize(): Promise<WindowSize>;
  /** Sizes the current window and resolves to the size it got, which a small screen may cap. */
  setWindowSize(size: WindowSize): Promise<WindowSize>;
  /** Ends the session, which closes the app. */
  close(): Promise<void>;
}

/** A WebDriver command the server answered with an error. */
export class WebDriverError extends Error {
  /** The W3C error code, such as `no such element`. */
  readonly code: string;

  constructor(code: string, message: string) {
    super(`${code}: ${message}`);
    this.name = "WebDriverError";
    this.code = code;
  }
}

/**
 * Attaches msedgedriver to the running app's WebView2 and returns the
 * session. `debuggerAddress` is the DevTools port the app's WebView2 opened,
 * such as `127.0.0.1:9222`. The app is started beforehand, not by the driver:
 * the shell's own browser arguments beat the variable msedgedriver would
 * use to open that port.
 */
export async function openSession(serverUrl: string, debuggerAddress: string): Promise<Driver> {
  const base = serverUrl.replace(/\/$/, "");
  const created = await command(base, "POST", "/session", {
    capabilities: {
      alwaysMatch: { browserName: "webview2", "ms:edgeOptions": { debuggerAddress } },
    },
  });
  const sessionId = readString(created, "sessionId");
  const session = `${base}/session/${encodeURIComponent(sessionId)}`;
  const call = (method: string, path: string, body?: unknown) =>
    command(session, method, path, body);
  const find = async (xpath: string): Promise<string> => {
    const found = await call("POST", "/element", { using: "xpath", value: xpath });
    return readElement(found);
  };
  const pointerClick = async (xpath: string, click: ClickKind): Promise<void> => {
    // Found before anything is sent: an XPath that finds nothing sends no actions.
    const actions = clickActions(await find(xpath), click);
    try {
      await call("POST", "/actions", actions);
    } finally {
      // WebDriver acts tick by tick, so Ctrl is already down when the move onto the element is
      // refused: the release also runs then, or later steps' clicks would arrive as Ctrl-clicks.
      await call("DELETE", "/actions");
    }
  };
  return {
    click: async (xpath) => {
      await call("POST", `/element/${await find(xpath)}/click`, {});
    },
    ctrlClick: (xpath) => pointerClick(xpath, { button: 0, heldKeys: [keys.control] }),
    middleClick: (xpath) => pointerClick(xpath, { button: 1, heldKeys: [] }),
    rightClick: (xpath) => pointerClick(xpath, { button: 2, heldKeys: [] }),
    type: async (xpath, text) => {
      await call("POST", `/element/${await find(xpath)}/value`, { text });
    },
    pressKeys: async (keys) => {
      await call("POST", "/actions", keyActions(keys));
      await call("DELETE", "/actions");
    },
    pressKeysDuringDrag: async (keys) => {
      await call("POST", "/actions", keyActions(keys));
    },
    releaseDrag: async () => {
      await call("DELETE", "/actions");
    },
    holdDrag: async (from, to) => {
      // No DELETE /actions: that would let the button go, which ends the drag.
      const halfway = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
      await call("POST", "/actions", {
        actions: [
          {
            type: "pointer",
            id: "mouse",
            parameters: { pointerType: "mouse" },
            actions: [
              pointerMove(from, 0),
              { type: "pointerDown", button: 0 },
              pointerMove(halfway, dragStepMs),
              pointerMove(to, dragStepMs),
            ],
          },
        ],
      });
    },
    attribute: async (xpath, name) => {
      const element = await find(xpath);
      const value = await call("GET", `/element/${element}/attribute/${encodeURIComponent(name)}`);
      return typeof value === "string" ? value : null;
    },
    cssValue: async (xpath, property) => {
      const element = await find(xpath);
      const value = await call("GET", `/element/${element}/css/${encodeURIComponent(property)}`);
      return typeof value === "string" ? value : "";
    },
    rect: async (xpath) => readRect(await call("GET", `/element/${await find(xpath)}/rect`)),
    focused: async () =>
      readFocused(await call("POST", "/execute/sync", { script: focusedScript, args: [] })),
    pageText: async () => {
      const text = await call("POST", "/execute/sync", {
        script: "return document.body.innerText;",
        args: [],
      });
      return typeof text === "string" ? text : "";
    },
    title: async () => {
      const title = await call("GET", "/title");
      return typeof title === "string" ? title : "";
    },
    windowLabel: async () => {
      // Tauri sets this before the page's own scripts run, so it names the window while the page
      // still has studio.html's "Halonic" title, which every window starts with.
      const label = await call("POST", "/execute/sync", {
        script: "return window.__TAURI_INTERNALS__?.metadata?.currentWindow?.label ?? '';",
        args: [],
      });
      return typeof label === "string" ? label : "";
    },
    shellRefusal: async (shellCommand) => {
      const refusal = await call("POST", "/execute/async", {
        script: shellRefusalScript,
        args: [shellCommand],
      });
      return typeof refusal === "string" ? refusal : "";
    },
    count: async (xpath) => {
      const found = await call("POST", "/elements", { using: "xpath", value: xpath });
      return Array.isArray(found) ? found.length : 0;
    },
    runAsync: (script, args) => call("POST", "/execute/async", { script, args }),
    describePage: async () => {
      const summary = await call("POST", "/execute/sync", { script: describeScript, args: [] });
      return typeof summary === "string" ? summary : "";
    },
    screenshot: async () => {
      const base64 = await call("GET", "/screenshot");
      if (typeof base64 !== "string")
        throw new WebDriverError("unknown error", "the screenshot isn't text");
      return Uint8Array.from(Buffer.from(base64, "base64"));
    },
    windowHandles: async () => {
      const handles = await call("GET", "/window/handles");
      return Array.isArray(handles) ? handles.filter((handle) => typeof handle === "string") : [];
    },
    switchToWindow: async (handle) => {
      await call("POST", "/window", { handle });
    },
    closeWindow: async () => {
      await call("DELETE", "/window");
    },
    windowSize: async () => readSize(await call("GET", "/window/rect")),
    setWindowSize: async ({ width, height }) =>
      readSize(await call("POST", "/window/rect", { width, height })),
    close: async () => {
      await call("DELETE", "");
    },
  };
}

/** How long each move of a drag takes, so the page hears it as a drag rather than a jump. */
const dragStepMs = 100;

/** The keys pressed together and let go in reverse order, as one W3C key action. */
function keyActions(keys: readonly string[]) {
  const down = keys.map((value) => ({ type: "keyDown", value }));
  const up = [...keys].reverse().map((value) => ({ type: "keyUp", value }));
  return { actions: [{ type: "key", id: "keyboard", actions: [...down, ...up] }] };
}

/** A W3C pointer move to `point`, which takes whole pixels, from the viewport's top left. */
function pointerMove(point: Point, duration: number) {
  const x = Math.round(point.x);
  const y = Math.round(point.y);
  return { type: "pointerMove", origin: "viewport", x, y, duration };
}

// The last argument of an async script is WebDriver's callback; a page without Tauri says so.
const shellRefusalScript = `
const [command, done] = arguments;
const internals = window.__TAURI_INTERNALS__;
if (internals === undefined) { done("no Tauri on this page"); return; }
internals.invoke(command).then(() => done(""), (refusal) => done(String(refusal)));
`;

// Runs in the page. Names every shown button the way a person would read it,
// so a step that can't find one says what was there instead.
const describeScript = `
  const shown = (element) => element.getClientRects().length > 0;
  const name = (element) =>
    (element.getAttribute("aria-label") || element.innerText || "").replace(/\\s+/g, " ").trim();
  const buttons = [...document.querySelectorAll("button, [role=button]")].filter(shown).map(name);
  const alerts = [...document.querySelectorAll("[role=alert], [role=status]")].map(name);
  const active = document.activeElement;
  return [
    "window " + innerWidth + "x" + innerHeight,
    "focus " + (active ? active.tagName + " " + name(active).slice(0, 40) : "none"),
    "buttons [" + buttons.filter((text) => text !== "").join(" | ") + "]",
    "alerts [" + alerts.filter((text) => text !== "").join(" | ") + "]",
  ].join("; ");
`;

// Runs in the page. Reads the focused element the way the kit's ring rule picks it
// (packages/studio/kit/src/theme-utilities.css).
const focusedScript = `
  const active = document.activeElement;
  if (!active || active === document.body) return null;
  return {
    tag: active.tagName,
    text: (active.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 60),
    codeFocused: active.matches(':is(h1, h2, h3, h4, h5, h6)[tabindex="-1"], [data-code-focus]'),
    boxShadow: getComputedStyle(active).boxShadow,
  };
`;

/**
 * How long one WebDriver command may take before the click test gives up on it. Scripts time out
 * after 30 s in the driver itself; without a limit here a call the driver never answers waits for
 * Node's own 5 minutes and fails as a bare "fetch failed", with no word of the call (HAL-22695).
 */
export const commandTimeoutMs = 120_000;

/**
 * Sends one WebDriver command and returns its `value`. A command that gets no answer, or none
 * within {@link commandTimeoutMs}, fails naming the method and path, so a step's note says which
 * call it was. `send` is `fetch` and `timeoutMs` {@link commandTimeoutMs}; tests give others.
 */
export async function command(
  base: string,
  method: string,
  path: string,
  body?: unknown,
  send: typeof fetch = fetch,
  timeoutMs = commandTimeoutMs,
): Promise<unknown> {
  const limit = new AbortController();
  const timer = setTimeout(
    () => limit.abort(new Error(`no answer within ${timeoutMs / 1000} s`)),
    timeoutMs,
  );
  const init: RequestInit = {
    method,
    headers: { "content-type": "application/json" },
    signal: limit.signal,
  };
  if (body !== undefined) init.body = JSON.stringify(body);
  let parsed: unknown;
  let response: Response;
  try {
    response = await answerTo(send, `${base}${path}`, init, `${method} ${path || "/"}`);
    parsed = await response.json();
  } finally {
    clearTimeout(timer);
  }
  const value = isRecord(parsed) ? parsed["value"] : undefined;
  if (!response.ok) {
    const error =
      isRecord(value) && typeof value["error"] === "string"
        ? value["error"]
        : `HTTP ${response.status}`;
    const message = isRecord(value) && typeof value["message"] === "string" ? value["message"] : "";
    throw new WebDriverError(error, message);
  }
  return value;
}

/** `send`'s answer to one call; a call with no answer fails naming it, such as `DELETE /window`. */
async function answerTo(
  send: typeof fetch,
  url: string,
  init: RequestInit,
  call: string,
): Promise<Response> {
  try {
    return await send(url, init);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new WebDriverError("no answer", `${call}: ${reason}`);
  }
}

function readString(value: unknown, key: string): string {
  const field = isRecord(value) ? value[key] : undefined;
  if (typeof field !== "string")
    throw new WebDriverError("unknown error", `the answer has no ${key}`);
  return field;
}

function readSize(value: unknown): WindowSize {
  const width = isRecord(value) ? value["width"] : undefined;
  const height = isRecord(value) ? value["height"] : undefined;
  if (typeof width !== "number" || typeof height !== "number") {
    throw new WebDriverError("unknown error", "the window rect has no width and height");
  }
  return { width, height };
}

function readRect(value: unknown): Rect {
  const x = isRecord(value) ? value["x"] : undefined;
  const y = isRecord(value) ? value["y"] : undefined;
  if (typeof x !== "number" || typeof y !== "number") {
    throw new WebDriverError("unknown error", "the element rect has no x and y");
  }
  return { x, y, ...readSize(value) };
}

function readFocused(value: unknown): Focused | undefined {
  if (!isRecord(value)) return undefined;
  const { tag, text, codeFocused, boxShadow } = value;
  return {
    tag: typeof tag === "string" ? tag : "",
    text: typeof text === "string" ? text : "",
    codeFocused: codeFocused === true,
    boxShadow: typeof boxShadow === "string" ? boxShadow : "",
  };
}

// msedgedriver attached through debuggerAddress may answer with the older
// JSON Wire key; run 45625816001 got an element without the W3C one.
function readElement(value: unknown): string {
  const field = isRecord(value) ? (value[elementKey] ?? value["ELEMENT"]) : undefined;
  if (typeof field !== "string") {
    const answer = JSON.stringify(value) ?? String(value);
    throw new WebDriverError(
      "unknown error",
      `the element answer has no id: ${answer.slice(0, 300)}`,
    );
  }
  return field;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
