import type { AgentActivity, MessagingRefusal } from "@halonicjs/ports";
import type { FileRefusal } from "./file-limits.ts";

/** Why the engine refused a message's files; it sends none of the message then. Approved on HAL-17459. */
const filesNotSent =
  "These files can't be sent. Up to 5 files of 10 MB each can: PNG, JPEG, GIF or WebP pictures, PDFs and text files.";

/** Option labels as one phrase: "Request changes and Reject", "A, B and C". */
const labelList = new Intl.ListFormat("en-GB", { type: "conjunction" });

/**
 * The Messenger's words. "Messenger" is the HAL-17421 renders' (approved by the board, 24 Nov); a
 * single conversation is "chat" in lower case, never the app's name (HAL-17358).
 */
export const messengerWords = {
  title: "Messenger",
  /** The list of chats, for a screen reader. */
  chatsLabel: "Chats",
  noChats: "No chats yet.",
  pickChat: "Pick a chat to read it.",
  /**
   * The Messenger with nothing connected: the words of Settings › Connections with no connection
   * (Noah's wording table on HAL-17498), so both places say the same. The shell's `NoConnections`
   * shows them; `title` and `connect` repeat its `noConnectionsWords` for the click test, which
   * reads this file in Node and can't load the shell.
   */
  noConnections: {
    title: "No connections",
    line: "Connect Paperclip to answer your agents' cards and chat with them from Inbox and Messenger.",
    connect: "Connect Paperclip",
  },
  noMatches: "No message in this chat matches.",
  /**
   * Loading and failed reads, in the Inbox's words (design review HAL-18481, improvement 3,
   * approved by the board on HAL-10, 25 Nov).
   */
  load: {
    chats: "Loading your chats",
    chat: "Loading this chat",
    chatsFailed: "Couldn't load your chats",
    chatFailed: "Couldn't load this chat",
    tryAgain: "Try again",
    /** After 10 seconds, the kit List's own words. */
    slow: "Still loading",
  },
  /** The chat's times and markers (design review HAL-18481, improvements 1, 2 and 4). */
  today: "Today",
  yesterday: "Yesterday",
  sending: "Sending…",
  /** Under the chat while its agent has a run on it (the board's request on HAL-18736). */
  typing: (name: string) => `${name} is typing…`,
  /** Under the chat when the agent's run ended without an answer (HAL-18743 plan, section 4). */
  stopped: (name: string) => `${name} stopped before answering`,
  /** The person's sent message: one tick (the board's request on HAL-18736, 19:00 UTC). */
  sent: "Sent",
  /** The person's message the chat's agent picked up: two ticks. */
  readAt: (time: string) => `Read ${time}`,
  /** The pill over the box while replies came in below where the person reads. */
  newMessages: (count: number) => (count === 1 ? "1 new message" : `${count} new messages`),
  /** The violet dot after a row's name while a card or question waits, for a screen reader. */
  needsYouDot: ", needs you",
  /** A row's count of the messages the person hasn't seen, capped (HAL-19132, point 5). */
  unreadCount: (count: number) => (count > 99 ? "99+" : String(count)),
  /** After the count, for a screen reader: "3 unread". */
  unread: " unread",
  /** On a row's hover and in the chat's ··· menu (Sofia's sketches D and H on HAL-19192). */
  markUnread: "Mark as unread",
  /** On an unread row's hover (sketch D on HAL-19192). */
  markRead: "Mark as read",
  /** A row's Mark as read for a screen reader or a voice user, so each row's button has its own name. */
  markReadFor: (name: string) => `Mark as read: ${name}`,
  /** A row's Mark as unread for a screen reader or a voice user. */
  markUnreadFor: (name: string) => `Mark as unread: ${name}`,
  /** In the chat's ··· menu: puts the chat at the top of the list (`messenger.pinned-chats`). */
  pinChat: "Pin chat",
  /** In a pinned chat's ··· menu. */
  unpinChat: "Unpin chat",
  /** Over the pinned chats at the top of the list, and their list's name for a screen reader. */
  pinned: "Pinned",
  /** Under the list's header when a fourth chat is pinned (Sofia's flows on HAL-20673, line 23). */
  pinsFull: "You can pin up to 3 chats.",
  /** Read out by the page's status after Pin chat; not shown (HAL-21136). */
  chatPinned: "Chat pinned.",
  /** Read out by the page's status after Unpin chat; not shown. */
  chatUnpinned: "Chat unpinned.",
  /** The chat header's ··· button, for a screen reader and as its tooltip. */
  moreActions: (name: string) => `More actions for ${name}`,
  /** Before the person's own message in a row's preview. */
  youSaid: "You: ",
  /** One pane at a time in a narrow window: back from the open chat to the list (HAL-18074). */
  backToChats: "Back to chats",
  /**
   * An automatic note's mark: its tooltip, the plan's wording (HAL-18743 section 4, approved by the
   * board on 25 Nov), which a screen reader reads before the note.
   */
  automatic: (name: string) =>
    `Written automatically from what ${name} is doing. ${name}'s own answer follows.`,
  /** Read out when the agent writes after the chat opened: its name and the message's start. */
  newMessage: (name: string, body: string) => `${name}: ${[...body].slice(0, 100).join("")}`,
  /**
   * The Team below the chats (`messenger.team-list`): the sidebar's own heading for its Team group
   * (HAL-17510 flows, Choice P1), which Messenger's list takes over (HAL-20673 rail flows, 2a).
   */
  team: "Team",
  activity: {
    idle: "Idle",
    working: "Working",
    waiting: "Waiting",
    paused: "Paused",
    other: "",
  } satisfies Record<AgentActivity, string>,
  composerLabel: (name: string) => `Message ${name}`,
  composerPlaceholder: (name: string) => `Message ${name}…`,
  /** Why a message stayed in the box; it is never sent later on its own. */
  kept: {
    offline: (source: string) => `${source} is offline. Your message stays here and isn't sent.`,
    "signed-out": (source: string) =>
      `You're signed out of ${source}. Sign in again to send; your message stays here.`,
    "not-found": () => "This chat is gone. Your message stays here and isn't sent.",
    "too-large": () => filesNotSent,
    "unsupported-type": () => filesNotSent,
    "bad-answer": () => "This can't be sent in this chat. Your message stays here and isn't sent.",
    // Sending from this box can't get these two: its `to` holds only the channel's members, and
    // a source without channels lists none to send in.
    "bad-members": () => "A channel needs at least 2 agents. Your message stays here.",
    "not-supported": (source: string) =>
      `${source} doesn't have channels. Your message stays here and isn't sent.`,
  } satisfies Record<MessagingRefusal, (source: string) => string>,
  you: "You",
  /** An agent's open card in its chat (HAL-17421 render 4e, approved by the board, 24 Nov). */
  card: {
    needsYou: "Needs you",
    alsoInInbox: "Also in your Inbox. Answering here answers it there.",
    /**
     * Instead of `alsoInInbox` when options needing a note were left out of the card (HAL-19018):
     * "Request changes needs a note: choose it in your Inbox."
     */
    needsNoteInInbox: (labels: readonly string[]) =>
      labels.length === 1
        ? `${labelList.format(labels)} needs a note: choose it in your Inbox.`
        : `${labelList.format(labels)} need a note: choose them in your Inbox.`,
    answeredBy: (name: string) => `${name} answered this first.`,
    answeredByYou: "You already answered this.",
    /** The link to a card's page in its source (`messenger.card-web-link`): "Open in Paperclip". */
    openIn: (site: string) => `Open in ${site}`,
    /**
     * That link on a card Halonic can't take an answer to (`messenger.answer-elsewhere`): "Answer
     * in Paperclip". The words are the board's (HAL-19002, item 10).
     */
    answerIn: (site: string) => `Answer in ${site}`,
    /** When sending an answer failed, as the Inbox says it, so a press is never silent (HAL-19350). */
    notRecorded: "Couldn't record your decision. Try again.",
    /** Read out once an option answered the card, which then leaves the chat. */
    answered: (option: string) => `Answered: ${option}.`,
  },
  /** The bar under the chat while cards wait (board decision on HAL-18471, 25 Nov). */
  cardsWaiting: (count: number) => (count === 1 ? "1 card waiting" : `${count} cards waiting`),
  askForUpdate: "Ask for an update",
  /** Files and screenshots in a chat: picked, pasted, or sent by the agent. */
  files: {
    attach: "Attach a file",
    remove: (name: string) => `Remove ${name}`,
    removed: (name: string) => `${name} removed.`,
    /** Why a file wasn't added to the box; the limits are `messengerFileLimits`. */
    refused: {
      "too-large": (name: string) => `${name} is over 10 MB, so it wasn't added.`,
      "too-many": () => "A message takes at most 5 files.",
      "unsupported-type": (name: string) =>
        `${name} can't be sent. PNG, JPEG, GIF and WebP pictures, PDFs and text files can.`,
    } satisfies Record<FileRefusal, (name: string) => string>,
    notSent: filesNotSent,
    pastedName: "Screenshot.png",
    show: (name: string) => `Show ${name}`,
    /** The Inbox's own line and button for a picture that didn't load. */
    notShown: "Couldn't load the image.",
    tryAgain: "Try again",
  },
  /** Why a quick action sent nothing; it is never sent later on its own. */
  notSent: {
    offline: (source: string) => `${source} is offline, so nothing was sent.`,
    "signed-out": (source: string) =>
      `You're signed out of ${source}, so nothing was sent. Sign in again first.`,
    "not-found": () => "This is gone, so nothing was sent.",
    "too-large": () => filesNotSent,
    "unsupported-type": () => filesNotSent,
    "bad-answer": () => "This can't be sent here, so nothing was sent.",
    // A quick action sends no `to` and starts no channel, so it can't get these two yet.
    "bad-members": () => "A channel needs at least 2 agents, so nothing was sent.",
    "not-supported": (source: string) => `${source} doesn't have channels, so nothing was sent.`,
  } satisfies Record<MessagingRefusal, (source: string) => string>,
} as const;
