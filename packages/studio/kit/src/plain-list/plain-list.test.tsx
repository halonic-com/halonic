// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { Avatar } from "../avatar/avatar.tsx";
import { render, unmountAll } from "../test/render.tsx";
import { PlainList, PlainRow, type PlainRowProps } from "./plain-list.tsx";

afterEach(unmountAll);

type RowOptions = Partial<PlainRowProps>;

function renderRow(options: RowOptions = {}) {
  const { container } = render(
    <PlainList label="Chats">
      <PlainRow
        id="chat-chief"
        picture={<Avatar name="Chief" />}
        title="Chief"
        line="Shall I merge #12?"
        time="09:30"
        onSelect={() => undefined}
        {...options}
      />
    </PlainList>,
  );
  const row = container.querySelector('[data-row-id="chat-chief"]') as HTMLElement;
  const button = row.querySelector("button") as HTMLButtonElement;
  const [titleLine, line] = [...(button.lastElementChild?.children ?? [])] as HTMLElement[];
  const title = titleLine?.querySelector("bdi")?.parentElement as HTMLElement;
  const lineText = line?.firstElementChild as HTMLElement;
  return { container, row, button, title, lineText };
}

const classesOf = (element: HTMLElement) => element.className.split(" ");

verifies("kit.plain-list", () => {
  it("draws an unread row with a semibold title, a full-colour line and its count", () => {
    const { container, button, title, lineText } = renderRow({
      unread: { label: " unread", count: "2" },
    });

    expect(container.querySelector("ul")?.getAttribute("aria-label")).toBe("Chats");
    expect(classesOf(title)).toContain("font-semibold");
    expect(classesOf(lineText)).toContain("text-fg");
    expect(button.querySelector("[data-unread]")?.textContent).toBe("2 unread");
    expect(button.textContent).toContain("2 unread");
    // The new design's 20px badge, at least as wide as it is high (HAL-20675).
    expect(classesOf(button.querySelector("[data-unread]") as HTMLElement)).toEqual(
      expect.arrayContaining(["h-5", "min-w-5", "px-1.5", "rounded-full"]),
    );
  });

  it("draws a read row with a regular title, a muted line and no mark", () => {
    const { button, title, lineText } = renderRow();

    expect(classesOf(title)).toContain("text-reading");
    expect(classesOf(title)).not.toContain("font-semibold");
    expect(classesOf(lineText)).toContain("text-fg-muted");
    expect(button.querySelector("[data-unread]")).toBeNull();
  });

  it("draws a blue dot for an unread row without a count, named for screen readers", () => {
    const { button } = renderRow({ unread: { label: "unread" } });
    const dot = button.querySelector("[data-unread]") as HTMLElement;

    expect(classesOf(dot)).toEqual(expect.arrayContaining(["rounded-full", "bg-primary"]));
    expect(dot.textContent).toBe("unread");
  });

  it("marks the current row and draws the flag as a violet dot with its words", () => {
    const { button } = renderRow({ current: true, flag: "needs you" });
    const flag = button.querySelector("[data-flag]") as HTMLElement;

    expect(button.getAttribute("aria-current")).toBe("true");
    expect(classesOf(button)).toContain("aria-[current=true]:bg-surface-muted");
    expect(classesOf(flag)).toEqual(expect.arrayContaining(["size-1.5", "bg-warning"]));
    expect(flag.textContent).toBe("needs you");
  });

  it("fills a hovered row lighter than the open row, so a neighbour never looks open", () => {
    const { button } = renderRow();

    // Noah's look check of 0.2.1 (HAL-22593): both were surface-muted.
    expect(classesOf(button)).toEqual(
      expect.arrayContaining([
        "not-aria-[current=true]:hover:bg-surface-subtle",
        "not-aria-[current=true]:active:bg-surface-subtle",
        "aria-[current=true]:bg-surface-muted",
      ]),
    );
    expect(classesOf(button)).not.toContain("hover:bg-surface-muted");
  });

  it("runs the action from a button of its own, in the time's place, without selecting", () => {
    const onSelect = vi.fn();
    const onClick = vi.fn();
    const { row, button } = renderRow({ onSelect, action: { label: "Mark as unread", onClick } });
    const action = row.querySelector(":scope > button:last-child") as HTMLButtonElement;
    const time = [...button.querySelectorAll("span")].find((span) => span.textContent === "09:30");

    expect(action.textContent).toBe("Mark as unread");
    expect(button.contains(action)).toBe(false);
    expect(classesOf(time as HTMLElement)).toContain("group-hover:invisible");
    act(() => action.click());
    expect(onClick).toHaveBeenCalledOnce();
    expect(onSelect).not.toHaveBeenCalled();

    act(() => button.click());
    expect(onSelect).toHaveBeenCalledOnce();
  });

  it("names the action with its spoken label, keeping the words seen", () => {
    const { row } = renderRow({
      action: {
        label: "Mark as read",
        spokenLabel: "Mark as read: Chief",
        onClick: () => undefined,
      },
    });
    const action = row.querySelector(":scope > button:last-child") as HTMLButtonElement;

    expect(action.getAttribute("aria-label")).toBe("Mark as read: Chief");
    expect(action.textContent).toBe("Mark as read");
  });

  it("gives the action the row's fill, so a long title's end doesn't show through it", () => {
    const long = "Chief, the agent that plans the releases and reviews every pull request";
    const { row, button } = renderRow({
      title: long,
      flag: "needs you",
      action: { label: "Mark as unread", onClick: () => undefined },
    });
    const action = row.querySelector(":scope > button:last-child") as HTMLButtonElement;

    expect(classesOf(action)).toEqual(
      expect.arrayContaining([
        "bg-surface-subtle",
        "group-has-[[aria-current=true]]:bg-surface-muted",
        "ps-2",
      ]),
    );
    expect(classesOf(button)).toEqual(
      expect.arrayContaining([
        "not-aria-[current=true]:group-hover:bg-surface-subtle",
        "not-aria-[current=true]:group-focus-within:bg-surface-subtle",
      ]),
    );
  });

  it("lets the hidden action take no clicks, but keeps it in the tab order", () => {
    const { row } = renderRow({ action: { label: "Mark as unread", onClick: () => undefined } });
    const action = row.querySelector(":scope > button:last-child") as HTMLButtonElement;

    expect(classesOf(action)).toEqual(
      expect.arrayContaining([
        "opacity-0",
        "pointer-events-none",
        "group-hover:pointer-events-auto",
        "group-focus-within:pointer-events-auto",
      ]),
    );
    expect(classesOf(action)).not.toContain("invisible");
  });

  it("draws the action's box 20px high on the time's line, its words centred in it", () => {
    const { row } = renderRow({ action: { label: "Mark as unread", onClick: () => undefined } });
    const action = row.querySelector(":scope > button:last-child") as HTMLButtonElement;

    expect(classesOf(action)).toEqual(
      expect.arrayContaining(["min-h-5", "top-4", "inline-flex", "items-center"]),
    );
    expect(classesOf(action)).not.toContain("min-h-6");
  });

  it("gives the action an invisible hit area 2px above and below its box, so it's 24px", () => {
    const { row } = renderRow({ action: { label: "Mark as unread", onClick: () => undefined } });
    const action = row.querySelector(":scope > button:last-child") as HTMLButtonElement;

    expect(classesOf(action)).toEqual(
      expect.arrayContaining([
        "after:absolute",
        "after:-inset-y-0.5",
        "after:inset-x-0",
        "after:content-['']",
      ]),
    );
  });

  it("rings the focused action inside its box, so the ring never covers the unread count", () => {
    const { row } = renderRow({ action: { label: "Mark as unread", onClick: () => undefined } });
    const action = row.querySelector(":scope > button:last-child") as HTMLButtonElement;

    expect(classesOf(action)).toEqual(
      expect.arrayContaining(["focus-ring-inset", "pe-1", "-me-1"]),
    );
    expect(classesOf(action)).not.toContain("focus-ring");
  });

  it("leaves a row without an action on its own hover fill", () => {
    const { button } = renderRow();

    expect(classesOf(button)).toContain("not-aria-[current=true]:hover:bg-surface-subtle");
    expect(classesOf(button)).not.toContain(
      "not-aria-[current=true]:group-focus-within:bg-surface-subtle",
    );
  });
});
