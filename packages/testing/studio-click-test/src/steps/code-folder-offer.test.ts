import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { button, type FakeStudio, fakeStudio } from "../fake-studio.test-helper.ts";
import { clickTestSteps } from "../steps.ts";
import { codeFolderOffer, offerChatBox, offerWords } from "./code-folder-offer.ts";
import { railEntryNamed } from "./more-follows-rail.ts";

const homeOnRail = railEntryNamed("Home");

/**
 * A Studio on Acme's code folder: Home on the rail, Get set up's offer when `offered`, and the
 * offer opening a chat whose box holds `box`.
 */
function studioThat({ offered = true, box = offerWords as string | null } = {}): FakeStudio {
  const studio = fakeStudio("Acme billing code");
  button(studio, "main", homeOnRail);
  if (offered) {
    button(studio, "main", offerWords, () => {
      studio.elements.set(offerChatBox, 1);
      studio.scriptAnswers.push(box);
    });
  }
  return studio;
}

verifies("studio-click-test.code-folder-offer-step", () => {
  it("runs last, right after code-folder-open, on the code folder that step leaves open", () => {
    const ids = clickTestSteps.map((step) => step.id);
    expect(ids.slice(-2)).toEqual(["code-folder-open", "code-folder-offer"]);
  });

  it("opens Home, opens the offer, and passes when the new chat's box holds its words", async () => {
    const studio = studioThat();
    await expect(codeFolderOffer.run(studio.context)).resolves.toEqual({ passed: true });
    expect(studio.clicks).toEqual([homeOnRail, offerWords]);
  });

  it("fails as NO_OFFER when Get set up doesn't offer the row", async () => {
    const studio = studioThat({ offered: false });
    await expect(codeFolderOffer.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_OFFER",
    });
  });

  it("fails as NO_CHAT when the offer opens no chat in Home's pane", async () => {
    const studio = studioThat();
    button(studio, "main", offerWords);
    await expect(codeFolderOffer.run(studio.context)).resolves.toMatchObject({
      passed: false,
      code: "NO_CHAT",
    });
  });

  it("fails as BOX_NOT_FILLED, saying what the box holds, when it holds something else", async () => {
    const studio = studioThat({ box: "" });
    const outcome = await codeFolderOffer.run(studio.context);
    expect(outcome).toMatchObject({ passed: false, code: "BOX_NOT_FILLED" });
    expect(outcome.note).toContain('holds ""');
  });
});
