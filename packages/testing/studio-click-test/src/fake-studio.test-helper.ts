import type { CardRecord } from "./card-seed.ts";
import type { StepContext } from "./runner.ts";
import type { SandboxPart } from "./sandbox-parts.ts";
import type { TestPaperclip } from "./test-paperclip.ts";
import type { KeyboardFocus } from "./top-level-windows.ts";
import type { Driver, Focused, Point, Rect, WindowSize } from "./webdriver.ts";

/** A window of the fake Studio: its text, and what each button click does to it. */
export interface FakeWindow {
  text: string;
  readonly buttons: Map<string, () => void>;
}

/** A Studio stand-in that answers the driver from scripted windows, and the context around it. */
export interface FakeStudio {
  readonly windows: Map<string, FakeWindow>;
  readonly clicks: string[];
  readonly typed: string[];
  /** What typing into each XPath's element does, such as Enter on a place opening its page. */
  readonly onType: Map<string, () => void>;
  readonly shortcuts: string[];
  /** How many visible top-level windows each exe has; one it doesn't name has one. */
  readonly topLevel: Map<string, number>;
  /** What closing each exe's top-level windows does, besides leaving it none. */
  readonly onCloseTopLevel: Map<string, () => void>;
  /** Where typing goes; by default the page in the frame of the shortcut opened last. */
  focus?: KeyboardFocus;
  /** The page root's attributes, such as `data-theme`. */
  readonly rootAttributes: Map<string, string>;
  current: string;
  /** The window title the driver reads. */
  title: string;
  /** How many elements each XPath finds; one it doesn't name finds none. */
  readonly elements: Map<string, number>;
  /** The computed background colour each XPath's element has; one it doesn't name has none. */
  readonly backgrounds: Map<string, string>;
  /** The computed height each XPath's element has; one it doesn't name has none. */
  readonly heights: Map<string, string>;
  /** Any other computed value, keyed `<xpath> <property>`, such as `//li white-space`. */
  readonly styles: Map<string, string>;
  /**
   * Buttons that a hidden copy comes before in the page, such as a closed menu's row: a click
   * reaches the shown one only through the XPath scope named here, and otherwise isn't interactable.
   */
  readonly shownWithin: Map<string, string>;
  /** Where each XPath's element is drawn; one it doesn't name isn't found. */
  readonly rects: Map<string, Rect>;
  /** The element that has focus; undefined when the page itself has it. */
  focused: Focused | undefined;
  approval: string | undefined;
  /**
   * The shell's native dialogs that are open, keyed `<title> › <button>`, with what pressing that
   * button does; pressing one closes it.
   */
  readonly shellDialogs: Map<string, () => void>;
  /** Every shell dialog button a step pressed, keyed as `shellDialogs` is. */
  readonly shellPresses: string[];
  /**
   * How the shell refuses each command a page calls, such as `not_focused`; one it doesn't name
   * answers.
   */
  readonly shellRefusals: Map<string, string>;
  /** Every shell command a step called from a page, in order. */
  readonly shellCalls: string[];
  /** Each time a step made the test Paperclip reachable (true) or not (false), in order. */
  readonly reachability: boolean[];
  /** What the fake test Paperclip answers: the card's status, the chat's comments, the key. */
  readonly paperclip: { status: string; comments: string[]; keyWorks: boolean | undefined };
  /** The seeded cards' copies by id, `inbox-<key>` and `messenger-<key>`; undefined fails the seed. */
  cards: Map<string, CardRecord> | undefined;
  /** The arguments of each script a step ran in the page, in order. */
  readonly scripts: Array<readonly unknown[]>;
  /** The text of each script a step ran in the page, in order. */
  readonly scriptBodies: string[];
  /** What the page's scripts answer, one each, in order; a script past them answers "seeded". */
  readonly scriptAnswers: unknown[];
  /** The main window's size; the installed app opens at 800 × 600. */
  windowSize: WindowSize;
  /** Every size a step set, in order. */
  readonly resizes: WindowSize[];
  /** Set to make the driver refuse to size the window, with this error. */
  resizeRefusal: string | undefined;
  /** The demo's files by their path in it; reading one it doesn't name fails as a missing file. */
  readonly demoFiles: Map<string, string>;
  /** Every demo file a step wrote, with its text, in order. */
  readonly demoWrites: { readonly path: string; readonly text: string }[];
  /** Every drag a step held down, in order. */
  readonly drags: { readonly from: Point; readonly to: Point }[];
  /** What a held drag does to the page, such as drawing a box. */
  onDrag: () => void;
  /** Whether a held drag's button is still down. */
  dragHeld: boolean;
  /**
   * What letting go of a held drag does to the page, such as selecting the box. A real
   * `pressKeys` ends in `DELETE /actions`, so it lets go too.
   */
  onRelease: () => void;
  /** The sandbox parts `sandboxParts` reads; none by default. */
  sandboxParts: SandboxPart[];
  /** The folders a step picked, with their files, in order. */
  readonly pickedFolders: { readonly name: string; readonly files: Record<string, string> }[];
  /** What picking a folder does to the page, such as opening it; why it couldn't, if it can't. */
  onPickFolder: () => string | undefined;
  readonly context: StepContext;
}

/** A fake Studio whose main window shows `text`. Buttons are added per test. */
export function fakeStudio(text = ""): FakeStudio {
  const studio: FakeStudio = {
    windows: new Map([["main", { text, buttons: new Map() }]]),
    clicks: [],
    typed: [],
    onType: new Map(),
    shortcuts: [],
    topLevel: new Map(),
    onCloseTopLevel: new Map(),
    rootAttributes: new Map(),
    current: "main",
    title: "",
    elements: new Map(),
    backgrounds: new Map(),
    heights: new Map(),
    styles: new Map(),
    shownWithin: new Map(),
    rects: new Map(),
    focused: undefined,
    approval: undefined,
    shellDialogs: new Map(),
    shellPresses: [],
    shellRefusals: new Map(),
    shellCalls: [],
    reachability: [],
    paperclip: { status: "pending", comments: [], keyWorks: true },
    cards: new Map(),
    scripts: [],
    scriptBodies: [],
    scriptAnswers: [],
    windowSize: { width: 800, height: 600 },
    resizes: [],
    resizeRefusal: undefined,
    demoFiles: new Map(),
    demoWrites: [],
    drags: [],
    onDrag: () => undefined,
    dragHeld: false,
    onRelease: () => undefined,
    sandboxParts: [],
    pickedFolders: [],
    onPickFolder: () => undefined,
    context: undefined as unknown as StepContext,
  };
  const window = () => studio.windows.get(studio.current) ?? { text: "", buttons: new Map() };
  const pressShortcut = (keys: readonly string[]) => {
    const name = keys.join("+");
    const press = window().buttons.get(name);
    if (press === undefined) throw new Error(`no shortcut: ${name}`);
    studio.clicks.push(name);
    press();
  };
  const releaseDrag = () => {
    if (!studio.dragHeld) return;
    studio.dragHeld = false;
    studio.onRelease();
  };
  // A Ctrl-click, a middle click or a right click works like a button named after the click and
  // the whole XPath, such as "Ctrl-click //nav…": `button` gives it what the click does to the page.
  const pointerClick = (kind: string, xpath: string) => {
    const name = `${kind} ${xpath}`;
    const press = window().buttons.get(name);
    if (press === undefined) throw new Error(`no such element: ${name}`);
    studio.clicks.push(name);
    press();
  };
  const driver: Driver = {
    ctrlClick: async (xpath) => pointerClick("Ctrl-click", xpath),
    middleClick: async (xpath) => pointerClick("Middle-click", xpath),
    rightClick: async (xpath) => pointerClick("Right-click", xpath),
    click: async (xpath) => {
      // A button or an option, named in full or by how it starts, or a row by the text it holds.
      const name = /normalize-space\(\)(?:[=,]|, )'([^']*)'/.exec(xpath)?.[1] ?? xpath;
      const press = window().buttons.get(name);
      if (press === undefined) throw new Error(`no such element: ${name}`);
      const scope = studio.shownWithin.get(name);
      if (scope !== undefined && !xpath.startsWith(scope))
        throw new Error(`element not interactable: ${name}`);
      studio.clicks.push(name);
      press();
    },
    type: async (xpath, text) => {
      studio.typed.push(text);
      studio.onType.get(xpath)?.();
    },
    // A shortcut works like a button named after its keys, joined with "+".
    pressKeys: async (keys) => {
      pressShortcut(keys);
      releaseDrag();
    },
    pressKeysDuringDrag: async (keys) => pressShortcut(keys),
    releaseDrag: async () => releaseDrag(),
    holdDrag: async (from, to) => {
      studio.drags.push({ from, to });
      studio.dragHeld = true;
      studio.onDrag();
    },
    attribute: async (_xpath, name) => studio.rootAttributes.get(name) ?? null,
    cssValue: async (xpath, property) =>
      studio.styles.get(`${xpath} ${property}`) ??
      (property === "height" ? studio.heights : studio.backgrounds).get(xpath) ??
      "",
    rect: async (xpath) => {
      const rect = studio.rects.get(xpath);
      if (rect === undefined) throw new Error(`no such element: ${xpath}`);
      return rect;
    },
    focused: async () => studio.focused,
    pageText: async () => window().text,
    title: async () => studio.title,
    // The fake names each window by its label, as Tauri does.
    windowLabel: async () => studio.current,
    shellRefusal: async (command) => {
      studio.shellCalls.push(command);
      return studio.shellRefusals.get(command) ?? "";
    },
    count: async (xpath) => studio.elements.get(xpath) ?? 0,
    runAsync: async (script, args) => {
      studio.scripts.push(args);
      studio.scriptBodies.push(script);
      return studio.scriptAnswers.length > 0 ? studio.scriptAnswers.shift() : "seeded";
    },
    describePage: async () => `buttons [${[...window().buttons.keys()].join(" | ")}]`,
    screenshot: async () => new Uint8Array([137, 80, 78, 71]),
    windowHandles: async () => [...studio.windows.keys()],
    switchToWindow: async (handle) => {
      studio.current = handle;
    },
    closeWindow: async () => {
      studio.windows.delete(studio.current);
    },
    windowSize: async () => studio.windowSize,
    setWindowSize: async (size) => {
      if (studio.resizeRefusal !== undefined) throw new Error(studio.resizeRefusal);
      studio.resizes.push(size);
      studio.windowSize = size;
      return size;
    },
    close: async () => undefined,
  };
  const paperclip: TestPaperclip = {
    seeded: {
      companyId: "company-1",
      approvalId: "approval-1",
      agentId: "agent-1",
      chatId: "chat-1",
      cardsFile: "cards.json",
    },
    approvalStatus: async () => studio.paperclip.status,
    chatComments: async () => studio.paperclip.comments,
    studioKeyWorks: async () => studio.paperclip.keyWorks,
    seedCard: async (fixture) => {
      const cards = studio.cards;
      if (cards === undefined) throw new Error("the agent never posted the card");
      for (const copy of ["inbox", "messenger"]) {
        cards.set(`${copy}-${fixture.key}`, { status: "pending", result: null });
      }
      return {
        Inbox: { issueId: `task-${fixture.key}`, id: `inbox-${fixture.key}` },
        Messenger: { issueId: "chat-1", id: `messenger-${fixture.key}` },
      };
    },
    seedCannotRunCard: async () => {
      if (studio.cards === undefined) throw new Error("Paperclip refused the card");
      studio.cards.set("inbox-cannot-run", { status: "pending", result: null });
      return { issueId: "task-cannot-run", id: "inbox-cannot-run" };
    },
    seedConnectionRequests: async () => {
      const cards = studio.cards;
      if (cards === undefined) throw new Error("the agent never posted the connection requests");
      for (const copy of ["inbox", "messenger"]) {
        cards.set(`${copy}-connection`, { status: "pending", result: null });
      }
      return {
        Inbox: { issueId: "chat-1", id: "inbox-connection" },
        Messenger: { issueId: "chat-1", id: "messenger-connection" },
      };
    },
    card: async (ref) => studio.cards?.get(ref.id) ?? { status: "missing", result: null },
  };
  Object.assign(studio, {
    context: {
      driver,
      paperclipUrl: "http://127.0.0.1:3199",
      sleep: async () => undefined,
      shellLog: async () => "engine: crashed 3 times in 5 minutes",
      // A start with arguments is kept as the name and its arguments, such as "Halonic --app ask".
      openShortcut: async (name: string, args: readonly string[] = []) => {
        studio.shortcuts.push([name, ...args].join(" "));
      },
      topLevelWindows: async (exe: string) =>
        Array.from({ length: studio.topLevel.get(exe) ?? 1 }, () => exe),
      closeTopLevelWindows: async (exe: string) => {
        studio.topLevel.set(exe, 0);
        studio.onCloseTopLevel.get(exe)?.();
      },
      keyboardFocus: async () =>
        studio.focus ?? { image: `${studio.shortcuts.at(-1) ?? "Halonic"}.exe`, focus: "page" },
      mainWindow: "main",
      approveSignIn: async () => studio.approval,
      pressShellDialog: async (dialog: string, buttonName: string) => {
        const key = shellDialogKey(dialog, buttonName);
        const press = studio.shellDialogs.get(key);
        if (press === undefined) return `No "${dialog}" dialog with ${buttonName} showed.`;
        studio.shellDialogs.delete(key);
        studio.shellPresses.push(key);
        press();
        return undefined;
      },
      paperclip,
      setPaperclipReachable: (reachable: boolean) => {
        studio.reachability.push(reachable);
      },
      demoFiles: {
        read: async (path: string) => {
          const text = studio.demoFiles.get(path);
          if (text === undefined) throw new Error(`ENOENT: no such file, open '${path}'`);
          return text;
        },
        write: async (path: string, text: string) => {
          studio.demoWrites.push({ path, text });
          studio.demoFiles.set(path, text);
        },
      },
      sandboxParts: async () => studio.sandboxParts,
      pickNewFolder: async (name: string, files: Readonly<Record<string, string>>) => {
        studio.pickedFolders.push({ name, files: { ...files } });
        return studio.onPickFolder();
      },
    } satisfies StepContext,
  });
  return studio;
}

/** How `FakeStudio.shellDialogs` keys a shell dialog's button. */
export function shellDialogKey(dialog: string, buttonName: string): string {
  return `${dialog} › ${buttonName}`;
}

/** Adds a button to a window of the fake Studio. */
export function button(
  studio: FakeStudio,
  windowName: string,
  name: string,
  press: () => void = () => undefined,
) {
  studio.windows.get(windowName)?.buttons.set(name, press);
}

/**
 * Draws a sidebar row at `parts.row` with the heights given for it and its picture, the kit's by
 * default. Whether the picture shows, rather than initials, each test sets itself.
 */
export function drawRow(
  studio: FakeStudio,
  parts: { readonly row: string; readonly picture: string },
  rowHeight = "72px",
  pictureHeight = "48px",
): void {
  studio.elements.set(parts.row, 1);
  studio.heights.set(parts.row, rowHeight);
  studio.heights.set(parts.picture, pictureHeight);
}

/** The computed values `drawRowFit` sets, the kit's for an Inbox row by default. */
export interface RowFitStyles {
  readonly titleClamp: string;
  readonly titleLineHeight: string;
  readonly metaWhiteSpace: string;
  readonly metaOverflow: string;
  readonly badgeHeight: string;
}

/**
 * Draws an Inbox row's title, meta line and avatar badge at `parts` with the computed values
 * given, the kit's by default: the title clamped to two 20px lines, the meta line cut on one,
 * and a 20px badge.
 */
export function drawRowFit(
  studio: FakeStudio,
  parts: { readonly title: string; readonly meta: string; readonly badge: string },
  styles: Partial<RowFitStyles> = {},
): void {
  for (const part of [parts.title, parts.meta, parts.badge]) studio.elements.set(part, 1);
  studio.styles.set(`${parts.title} -webkit-line-clamp`, styles.titleClamp ?? "2");
  studio.styles.set(`${parts.title} line-height`, styles.titleLineHeight ?? "20px");
  studio.styles.set(`${parts.meta} white-space`, styles.metaWhiteSpace ?? "nowrap");
  studio.styles.set(`${parts.meta} text-overflow`, styles.metaOverflow ?? "ellipsis");
  studio.heights.set(parts.badge, styles.badgeHeight ?? "20px");
}

/** Draws an element at `xpath` with the computed values given, keyed by CSS property. */
export function drawStyles(
  studio: FakeStudio,
  xpath: string,
  values: Readonly<Record<string, string>>,
): void {
  studio.elements.set(xpath, 1);
  for (const [property, value] of Object.entries(values)) {
    studio.styles.set(`${xpath} ${property}`, value);
  }
}

/**
 * Draws a row of filter chips whose first chip is at `parts`, with the kit's 32px least height and
 * full corners unless `values` says otherwise.
 */
export function drawFilterChip(
  studio: FakeStudio,
  parts: { readonly chip: string; readonly pill: string },
  values: { readonly minHeight?: string; readonly radius?: string } = {},
): void {
  drawStyles(studio, parts.chip, { "min-height": values.minHeight ?? "32px" });
  drawStyles(studio, parts.pill, {
    "border-top-left-radius": values.radius ?? "3.40282e+38px",
  });
}

/**
 * Draws a chat's message box at `textarea` inside its kit box at `box`, with the kit's 26px corners
 * and 52px least height unless `values` says otherwise.
 */
export function drawComposer(
  studio: FakeStudio,
  parts: { readonly textarea: string; readonly box: string },
  values: Readonly<Record<string, string>> = {},
): void {
  studio.elements.set(parts.textarea, 1);
  drawStyles(studio, parts.box, {
    "border-top-left-radius": "26px",
    "min-height": "52px",
    ...values,
  });
}
