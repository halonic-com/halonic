// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it } from "vitest";
import { render, unmountAll } from "../test/render.tsx";
import { ListColumnHeader } from "./list-column-header.tsx";

afterEach(unmountAll);

function classesOf(element: Element | null | undefined): string[] {
  return (element?.className ?? "").split(" ");
}

verifies("kit.list-column-header", () => {
  it("shows the title alone as an h1 in the list title's type, in a 64px bar with 20px sides", () => {
    const { container } = render(<ListColumnHeader title="Inbox" />);
    const header = container.querySelector("header") as HTMLElement;
    const bar = header.firstElementChild as HTMLElement;
    const heading = header.querySelector("h1") as HTMLElement;

    expect(classesOf(bar)).toEqual(expect.arrayContaining(["h-16", "px-5", "items-center"]));
    expect(heading.textContent).toBe("Inbox");
    expect(classesOf(heading)).toContain("text-list-title");
    expect(classesOf(heading.firstElementChild)).toContain("truncate");
    // Nothing else in the header: no detail, no actions, no line, and no edge under it.
    expect(heading.children).toHaveLength(1);
    expect(bar.children).toHaveLength(1);
    expect(header.children).toHaveLength(1);
    expect(header.className).not.toMatch(/border|shadow/);
  });

  it("puts a muted detail beside the title, inside the heading and read after a comma", () => {
    const { container } = render(<ListColumnHeader title="Runs" detail="2 running" />);
    const heading = container.querySelector("h1") as HTMLElement;
    const detail = heading.lastElementChild as HTMLElement;

    expect(heading.textContent).toBe("Runs, 2 running");
    expect(detail.querySelector(".sr-only")?.textContent).toBe(", ");
    expect(classesOf(detail)).toEqual(
      expect.arrayContaining(["shrink-0", "text-body", "text-fg-muted"]),
    );
    expect(classesOf(detail)).not.toContain("truncate");
  });

  it("puts the actions at the end of the bar, 8px apart and never shrunk", () => {
    const { container } = render(
      <ListColumnHeader
        title="Inbox"
        actions={
          <>
            <button type="button">New request</button>
            <button type="button">More</button>
          </>
        }
      />,
    );
    const bar = container.querySelector("header")?.firstElementChild as HTMLElement;
    const actions = bar.lastElementChild as HTMLElement;

    expect(classesOf(bar)).toContain("gap-2");
    expect(classesOf(actions)).toEqual(expect.arrayContaining(["shrink-0", "gap-2"]));
    expect(Array.from(actions.children, (child) => child.textContent)).toEqual([
      "New request",
      "More",
    ]);
    expect(classesOf(bar.firstElementChild)).toEqual(expect.arrayContaining(["min-w-0", "flex-1"]));
  });

  it("shows a muted line under the bar that wraps rather than be cut", () => {
    const { container } = render(
      <ListColumnHeader title="Runs" line="Today: 14 runs · $1.20 · 2 failed" />,
    );
    const header = container.querySelector("header") as HTMLElement;
    const line = header.querySelector("p") as HTMLElement;

    expect(line.previousElementSibling).toBe(header.firstElementChild);
    expect(line.textContent).toBe("Today: 14 runs · $1.20 · 2 failed");
    expect(classesOf(line)).toEqual(
      expect.arrayContaining(["flex-wrap", "px-5", "text-body", "text-fg-muted"]),
    );
    expect(classesOf(line)).not.toContain("truncate");
  });

  it("is an h2 with headingLevel 2 and gives the heading its id", () => {
    const { container } = render(
      <ListColumnHeader title="Inbox" headingLevel={2} id="inbox-list-title" />,
    );
    expect(container.querySelector("h1")).toBeNull();
    expect(container.querySelector("h2")?.id).toBe("inbox-list-title");
  });

  it("leaves out a detail, actions or line that React would draw nothing for", () => {
    const { container } = render(
      <ListColumnHeader title="Runs" detail={null} actions={false} line="" />,
    );
    const header = container.querySelector("header") as HTMLElement;
    expect(header.querySelector("h1")?.textContent).toBe("Runs");
    expect(header.querySelector("p")).toBeNull();
    expect(header.firstElementChild?.children).toHaveLength(1);
  });
});
