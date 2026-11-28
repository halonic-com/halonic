// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { createRef } from "react";
import { afterEach, expect, it } from "vitest";
import { Avatar } from "../avatar/avatar.tsx";
import { render, unmountAll } from "../test/render.tsx";
import { ContentHeader } from "./content-header.tsx";

afterEach(unmountAll);

verifies("kit.content-header", () => {
  it("shows the picture, the title as a heading over its line, and the actions last", () => {
    const { container } = render(
      <ContentHeader
        picture={<Avatar name="Chief" size="header" />}
        title="Chief"
        line="Paperclip · Acme"
        actions={<button type="button">Find</button>}
      />,
    );
    const header = container.querySelector("header") as HTMLElement;
    const heading = header.querySelector("h2") as HTMLElement;

    expect(header.className.split(" ")).toEqual(
      expect.arrayContaining([
        "h-16",
        "gap-4",
        "shadow-header",
        // Forced colours drop the shadow, so the edge comes back as a border there.
        "forced-colors:border-b",
        "forced-colors:border-[CanvasText]",
      ]),
    );
    expect(header.className.split(" ")).not.toContain("border-b");
    // On a phone the gaps narrow to 12px, so a one-pane header's title keeps its room (HAL-20776).
    expect(header.className.split(" ")).toContain("phone:gap-3");
    expect(heading.parentElement?.className.split(" ")).toEqual(
      expect.arrayContaining(["-ml-px", "phone:ml-0"]),
    );
    expect(header.firstElementChild?.className.split(" ")).toContain("size-10");
    expect(heading.textContent).toBe("Chief");
    expect(heading.className.split(" ")).toContain("truncate");
    expect(header.querySelector("p")?.textContent).toBe("Paperclip · Acme");
    expect(header.lastElementChild?.textContent).toBe("Find");
  });

  it("shows only the heading beside the picture without a line", () => {
    const { container } = render(<ContentHeader picture={<Avatar name="Ada" />} title="Ada" />);
    expect(container.querySelector("p")).toBeNull();
    expect(container.querySelector("h2")?.textContent).toBe("Ada");
  });
});

verifies("kit.content-header-hairline", () => {
  it("draws a hairline under the header in place of the shadow", () => {
    const { container } = render(
      <ContentHeader picture={<Avatar name="Ada" />} title="Ada" edge="hairline" />,
    );
    const classes = (container.querySelector("header") as HTMLElement).className.split(" ");
    expect(classes).toEqual(expect.arrayContaining(["h-16", "border-b", "border-border"]));
    expect(classes).not.toContain("shadow-header");
  });

  it("keeps the shadow without an edge", () => {
    const { container } = render(<ContentHeader picture={<Avatar name="Ada" />} title="Ada" />);
    const classes = (container.querySelector("header") as HTMLElement).className.split(" ");
    expect(classes).toContain("shadow-header");
    expect(classes).not.toContain("border-border");
  });
});

verifies("kit.content-header-heading-ref", () => {
  it("hands the ref its heading, focusable from code but not from Tab", () => {
    const headingRef = createRef<HTMLHeadingElement>();
    const { container } = render(
      <ContentHeader
        picture={<Avatar name="Ada" />}
        title="orders.ts"
        titleHint="src/checkout/orders.ts"
        headingRef={headingRef}
      />,
    );
    const heading = container.querySelector("h2") as HTMLElement;

    expect(headingRef.current).toBe(heading);
    expect(heading.getAttribute("tabindex")).toBe("-1");
    expect(heading.getAttribute("title")).toBe("src/checkout/orders.ts");
    headingRef.current?.focus();
    expect(document.activeElement).toBe(heading);
  });

  it("leaves the heading out of the focus without a ref", () => {
    const { container } = render(<ContentHeader picture={<Avatar name="Ada" />} title="Ada" />);
    const heading = container.querySelector("h2") as HTMLElement;
    expect(heading.hasAttribute("tabindex")).toBe(false);
    expect(heading.hasAttribute("title")).toBe(false);
  });
});
