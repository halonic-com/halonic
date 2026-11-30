import type { AnswerResult, InboxItem } from "@halonicjs/ports";
import { act, useSyncExternalStore } from "react";
import type { OwnerCheckAvailable } from "../phone/gateway-client.ts";
import { PhoneInbox } from "../phone/inbox/phone-inbox.tsx";
import { usePhoneInbox } from "../phone/inbox/use-phone-inbox.tsx";
import { GatewayScene, SCENE_COMPUTER } from "./gateway-scene.ts";
import { render } from "./render.tsx";

/** The scenes the tests mounted, for `disposeScenes` to close after each one. */
export const scenes: GatewayScene[] = [];

/** Closes every scene a test mounted. */
export function disposeScenes(): void {
  for (const scene of scenes.splice(0)) scene.client.dispose();
}

/** When the cards were asked. */
export const asked = "2026-11-25T14:00:00.000Z";
/** When an answer landed. */
export const answeredAt = "2026-11-25T14:02:00.000Z";

/** An open card from Chief, "Ship phase 2 now?" with Today and Later, unless `overrides` say else. */
export function item(overrides: Partial<InboxItem> = {}): InboxItem {
  return {
    id: "i-1",
    source: "acme",
    from: { kind: "agent", agent: "chief", name: "Chief" },
    question: "Ship phase 2 now?",
    options: [
      { id: "today", label: "Today" },
      { id: "later", label: "Later" },
    ],
    attachments: [],
    createdAt: asked,
    state: { kind: "open" },
    ...overrides,
  };
}

/** A risky card. */
export const hire = item({ id: "i-hire", question: "Hire a designer?", risk: "risky" });

/**
 * The phone's Inbox over a gateway scene whose host has `items`, its list saying `answersRisky`;
 * `ownerCheck` stands for the shell's, answering `screenLock` at once unless a test passes its own.
 */
export async function mountInbox(
  items: readonly InboxItem[],
  {
    answersRisky = false,
    screenLock = true,
    ownerCheck = () => Promise.resolve({ approval: screenLock, answer: screenLock }),
  }: { answersRisky?: boolean; screenLock?: boolean; ownerCheck?: OwnerCheckAvailable } = {},
) {
  const scene = new GatewayScene(ownerCheck);
  scenes.push(scene);
  // Counted by hand: test-support is not a test file, so it may not import vitest.
  const settingsOpened = { times: 0 };
  function Inbox() {
    const view = useSyncExternalStore(scene.client.subscribe.bind(scene.client), () =>
      scene.client.view(),
    );
    const items = usePhoneInbox(scene.client.messaging, view.canAnswer);
    return (
      <PhoneInbox
        items={items}
        view={view}
        messaging={scene.client.messaging}
        computer={SCENE_COMPUTER}
        onOpenSettings={() => {
          settingsOpened.times += 1;
        }}
      />
    );
  }
  render(<Inbox />);
  await step(() => {
    scene.connect();
    scene.list([], answersRisky);
  });
  await step(() => {
    const replyTo = scene.tunnel.lastOf("msg-read").id;
    scene.host({ type: "msg-data", replyTo, what: "inbox", items: [...items] });
  });
  return { scene, settingsOpened };
}

/** Plays `play`, then lets React and the scene's promises settle. */
export async function step(play: () => void): Promise<void> {
  await act(async () => {
    play();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** The button that says `name` or is labelled so. */
export function button(name: string): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find(
    (each) => each.textContent?.trim() === name || each.getAttribute("aria-label") === name,
  );
  if (found === undefined) throw new Error(`No button ${name}`);
  return found;
}

/** Presses the button that says `name`. */
export async function press(name: string): Promise<void> {
  await step(() => button(name).click());
}

/** The Inbox row of the card titled `title`: its title, who asks, any hint, then its wait. */
export function row(title: string): HTMLButtonElement {
  const found = [...document.querySelectorAll<HTMLButtonElement>("li > button")].find((each) =>
    each.textContent?.startsWith(title),
  );
  if (found === undefined) throw new Error(`No row ${title}`);
  return found;
}

/** Opens the card titled `title` from its row. */
export async function open(title: string): Promise<void> {
  await step(() => row(title).click());
}

/** The list's heading as a screen reader hears it: "Needs you, 2 waiting". */
export const heading = () =>
  [...(document.querySelector("section h2")?.childNodes ?? [])]
    .map((node) => node.textContent)
    .join("")
    .replace("· ", "");

/** Everything the screen says. */
export const text = () => document.body.textContent ?? "";

/** The Callout of a phone without a screen lock. */
export const noScreenLock =
  "Set a screen lock on this phone to answer from it. Reading still works.";

/** The host says its Inbox changed, and answers the phone's new read with `items`. */
export async function reread(scene: GatewayScene, items: readonly InboxItem[]): Promise<void> {
  await step(() => scene.host({ type: "msg-changed", source: "acme" }));
  await step(() => {
    const replyTo = scene.tunnel.lastOf("msg-read").id;
    scene.host({ type: "msg-data", replyTo, what: "inbox", items: [...items] });
  });
}

/** The host answers the phone's one `msg-answer` with `result`. */
export async function result(scene: GatewayScene, answer: AnswerResult): Promise<void> {
  const replyTo = scene.tunnel.lastOf("msg-answer").id;
  await step(() => scene.host({ type: "msg-result", replyTo, result: answer }));
}
