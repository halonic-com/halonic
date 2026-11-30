// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, it, vi } from "vitest";
import { click, render, unmountAll } from "../test/render.tsx";
import { Card } from "./card.tsx";

afterEach(() => {
  unmountAll();
});

/** The element a section is named by, through `aria-labelledby`. */
function nameOf(section: Element): string | null | undefined {
  const id = section.getAttribute("aria-labelledby");
  return id === null ? null : document.getElementById(id)?.textContent;
}

/** The element that names a section: its title heading or caption label. */
function nameElement(section: Element): HTMLElement {
  return document.getElementById(section.getAttribute("aria-labelledby") ?? "") as HTMLElement;
}

verifies("kit.card", () => {
  it("is a bordered surface box with a 12px radius and no shadow at rest", () => {
    const { container } = render(<Card>12 runs this week</Card>);
    const card = container.firstElementChild as HTMLElement;
    expect(card.tagName).toBe("DIV");
    expect(card.className).toContain("rounded-md border bg-surface");
    // Its own text style, so its content doesn't take a bigger size from the page.
    expect(card.className).toContain("text-body");
    expect(card.className).toContain("border-border");
    expect(card.className).toContain("p-4");
    expect(card.className).not.toContain("shadow");
  });

  it("names its section after its title, a heading at level 3 by default", () => {
    const { container } = render(
      <Card title="Model providers" actions={<button type="button">Add</button>}>
        Two providers
      </Card>,
    );
    const section = container.querySelector("section") as HTMLElement;
    const heading = section.querySelector("h3") as HTMLElement;
    expect(nameOf(section)).toBe("Model providers");
    expect(heading.className).toContain("text-section");
    expect(heading.parentElement?.className).toContain("border-b border-border px-4 py-3");
    expect(heading.parentElement?.lastElementChild?.textContent).toBe("Add");
  });

  it("takes another heading level", () => {
    const { container } = render(
      <Card title="Budget" headingLevel={2}>
        Within budget
      </Card>,
    );
    expect(container.querySelector("h2")?.textContent).toBe("Budget");
  });

  it("names its section after a caption label, written in sentence case", () => {
    const { container } = render(<Card label="When">Every weekday at 9:00</Card>);
    const section = container.querySelector("section") as HTMLElement;
    const label = section.querySelector("p") as HTMLElement;
    expect(nameOf(section)).toBe("When");
    expect(label.className).toContain("text-label uppercase text-fg-muted");
    expect(section.querySelector("h1, h2, h3, h4")).toBeNull();
  });

  it("draws a caption label as a heading when given a level, with the caption's look", () => {
    const { container } = render(
      <Card label="When" headingLevel={2}>
        Every weekday at 9:00
      </Card>,
    );
    const section = container.querySelector("section") as HTMLElement;
    const heading = section.querySelector("h2") as HTMLElement;
    expect(nameOf(section)).toBe("When");
    expect(heading.textContent).toBe("When");
    expect(heading.className).toContain("text-label uppercase text-fg-muted");
  });

  it("takes a title or a label, never both, and an interactive card holds no actions", () => {
    const run = <button type="button">Run</button>;
    // @ts-expect-error A card has a title or a label, not both.
    const both = <Card title="When" label="When" children="…" />;
    // @ts-expect-error An interactive card is one target, so it has no actions.
    const nested = <Card onClick={() => {}} actions={run} children="…" />;
    // @ts-expect-error Actions sit in a header, so a card without a title or label has none.
    const headless = <Card actions={run} children="…" />;
    expect([both, nested, headless]).toHaveLength(3);
  });

  it("is one button as a whole when interactive, lifting its edge on hover", async () => {
    const onClick = vi.fn();
    const { container } = render(<Card onClick={onClick}>Daily digest</Card>);
    const button = container.querySelector("button") as HTMLButtonElement;
    expect(button.type).toBe("button");
    expect(button.className).toContain("hover:shadow-1");
    expect(button.className).toContain("hover:border-border-strong");
    expect(button.className).toContain("contrast-more:hover:border-fg-muted");
    expect(button.className).toContain("focus-ring");
    expect(button.className).toContain("active:bg-surface-subtle");
    // Tailwind's default list already holds the colours and the shadow: no bracket value.
    expect(button.className.split(" ")).toContain("transition");
    expect(button.className).not.toContain("transition-[");
    await click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("has no header for an empty title, label or actions", () => {
    const { container } = render(
      <>
        <Card title="">One</Card>
        <Card label="" actions={false}>
          Two
        </Card>
      </>,
    );
    expect(container.querySelector("section")).toBeNull();
    expect(container.querySelectorAll("div.p-4")).toHaveLength(2);
  });

  it("keeps its actions when the title turns out empty, in an unnamed header row", () => {
    const name = "";
    const { container } = render(
      <Card title={name && `Agents of ${name}`} actions={<button type="button">Add</button>}>
        No agents yet
      </Card>,
    );
    const card = container.firstElementChild as HTMLElement;
    expect(card.tagName).toBe("DIV");
    expect(card.hasAttribute("aria-labelledby")).toBe(false);
    expect(card.querySelector("h1, h2, h3, h4")).toBeNull();
    const row = card.firstElementChild as HTMLElement;
    expect(row.className).toContain("border-b border-border px-4 py-3");
    expect(row.textContent).toBe("Add");
    expect(card.lastElementChild?.textContent).toBe("No agents yet");
  });

  it("shows an error with a danger edge", () => {
    const { container } = render(<Card state="error">Last run failed</Card>);
    expect((container.firstElementChild as HTMLElement).className).toContain("border-danger");
  });

  it("keeps its danger edge on hover when interactive", () => {
    const { container } = render(
      <Card state="error" onClick={() => {}}>
        Last run failed
      </Card>,
    );
    const button = container.querySelector("button") as HTMLButtonElement;
    expect(button.className).toContain("border-danger");
    expect(button.className).toContain("hover:shadow-1");
    expect(button.className).not.toContain("hover:border-");
  });

  it("is disabled with fg-disabled text and no hover, and still opens", async () => {
    const onClick = vi.fn();
    const { container } = render(
      <Card state="disabled" onClick={onClick}>
        Paused
      </Card>,
    );
    const button = container.querySelector("button") as HTMLButtonElement;
    // It has no header, so the box itself fades.
    expect(button.className).toContain("text-fg-disabled");
    expect(button.className).not.toContain("hover:");
    await click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("fades only the name of a disabled card, so the reason and the header's switch keep their look", () => {
    const { container } = render(
      <Card title="Mail triage" state="disabled" actions={<button type="button">Turn on</button>}>
        <span className="text-fg-muted">Paused</span>
      </Card>,
    );
    const section = container.querySelector("section") as HTMLElement;
    expect(section.className).not.toContain("text-fg-disabled");
    expect(nameElement(section).className).toContain("text-fg-disabled");
    expect(section.querySelector("button")?.closest(".text-fg-disabled")).toBeNull();
  });

  it("fades a disabled card's caption label in place of its fg-muted", () => {
    const { container } = render(
      <Card label="When" state="disabled">
        Every weekday at 9:00
      </Card>,
    );
    const label = nameElement(container.querySelector("section") as HTMLElement);
    expect(label.className).toContain("text-fg-disabled");
    expect(label.className).not.toContain("text-fg-muted");
  });

  it("fades the box of a disabled card without a header", () => {
    const { container } = render(<Card state="disabled">Not connected</Card>);
    expect((container.firstElementChild as HTMLElement).className).toContain("text-fg-disabled");
  });
});

verifies("kit.card-head-wrap", () => {
  it("lets the actions wrap under the name, 4px below it", () => {
    const { container } = render(
      <Card title="Payment account" actions={<span>Only owners can change this</span>}>
        Connected
      </Card>,
    );
    const name = nameElement(container.firstElementChild as HTMLElement);
    const header = name.parentElement as HTMLElement;
    expect(header.className).toContain("flex flex-wrap items-center gap-x-3 gap-y-1");
    // The name takes the free room: the actions end a shared row and start a row of their own.
    expect(name.className).toContain("min-w-0 grow");
    const actions = header.lastElementChild as HTMLElement;
    expect(actions.textContent).toBe("Only owners can change this");
    expect(actions.className).toContain("shrink-0");
    expect(actions.className).not.toContain("ml-auto");
  });

  it("lays a caption label's header out the same way", () => {
    const { container } = render(
      <Card label="When" actions={<span>On</span>}>
        Weekdays at 07:30
      </Card>,
    );
    const name = nameElement(container.firstElementChild as HTMLElement);
    expect(name.className).toContain("min-w-0 grow");
    expect((name.parentElement as HTMLElement).className).toContain("flex-wrap");
    expect((name.nextElementSibling as HTMLElement).className).not.toContain("ml-auto");
  });

  it("lets a disabled card's faded title take the free room too", () => {
    const { container } = render(
      <Card title="Mail triage" state="disabled" actions={<button type="button">Turn on</button>}>
        Not connected
      </Card>,
    );
    const name = nameElement(container.firstElementChild as HTMLElement);
    expect(name.className).toContain("text-fg-disabled");
    // Without `grow` the actions would sit right after the title, not at the end of the row.
    expect(name.className).toContain("min-w-0 grow");
  });

  it("keeps the actions of an unnamed header on the right", () => {
    const { container } = render(
      <Card title="" actions={<button type="button">Add</button>}>
        No agents yet
      </Card>,
    );
    const actions = container.querySelector("button")?.parentElement as HTMLElement;
    expect(actions.className).toContain("ml-auto");
  });
});

verifies("kit.switch-row-target", () => {
  it("makes a header with actions the box a row target covers, 48px on a phone", () => {
    const { container } = render(
      <Card label="When" headingLevel={2} actions={<span>On</span>}>
        Weekdays at 07:30
      </Card>,
    );
    const header = nameElement(container.firstElementChild as HTMLElement)
      .parentElement as HTMLElement;
    expect(header.className).toContain("relative phone:min-h-touch");
  });

  it("leaves a header without actions as it is", () => {
    const { container } = render(<Card label="Starts">Briefing</Card>);
    const header = nameElement(container.firstElementChild as HTMLElement)
      .parentElement as HTMLElement;
    expect(header.className).not.toContain("relative");
    expect(header.className).not.toContain("min-h-touch");
  });
});

verifies("kit.card", () => {
  it("keeps an unavailable card in the Tab order, names its reason and ignores clicks", () => {
    const onClick = vi.fn();
    const { container } = render(
      <Card onClick={onClick} unavailable={{ reason: "why" }}>
        Seat A
      </Card>,
    );
    const button = container.querySelector("button") as HTMLButtonElement;
    click(button);
    expect(onClick).not.toHaveBeenCalled();
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.getAttribute("aria-describedby")).toBe("why");
    expect(button.disabled).toBe(false);
  });

  it("draws an unavailable card as it was, with no fade and no hover lift (HAL-17515 s09)", () => {
    const { container } = render(
      <Card onClick={() => {}} unavailable={{ reason: "why" }}>
        Seat A
      </Card>,
    );
    const button = container.querySelector("button") as HTMLButtonElement;
    expect(button.className).not.toContain("text-fg-disabled");
    expect(button.className).not.toContain("hover:shadow-1");
  });
});
