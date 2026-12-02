import { expect, test } from "@playwright/test";

/**
 * The rail entry menu opened from the keyboard (`shell.rail-entry-window`): Escape closes it and
 * gives the focus back to the entry, whose tooltip shows again, with no error on the page. The
 * browser gave the focus back while the menu was still hiding, so the tooltip's `showPopover`
 * threw (HAL-22735, look check HAL-22730). jsdom has no Popover API of its own, so a real Chromium
 * and WebKit check it. Playwright has no `verifies()`; `rail-entry-menu.test.tsx` names the
 * requirement.
 */
test("Escape on an entry's menu opened with Shift F10 gives the entry its focus and tooltip", async ({
  page,
}) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/rail-frame.html?windows");
  const inbox = page
    .locator("[data-icon-rail]")
    .getByRole("button", { name: "Inbox", exact: true });
  await expect(inbox).toBeVisible();
  // A key first, so the focus that follows is the keyboard's and shows the tooltip.
  await page.keyboard.press("Shift");
  await inbox.focus();
  const tooltip = page.locator('[role="tooltip"]:popover-open', { hasText: "Inbox" });
  await expect(tooltip).toBeVisible();

  await page.keyboard.press("Shift+F10");
  const menu = page.getByRole("menu", { name: "Inbox" });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");

  await expect(menu).toBeHidden();
  await expect(inbox).toBeFocused();
  await expect(tooltip).toBeVisible();
  expect(errors).toEqual([]);
});
