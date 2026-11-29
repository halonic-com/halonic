import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import {
  answerFitsItem,
  type InboxActionRequest,
  type InboxAnswer,
  type InboxItem,
  type InboxQuestion,
  type InboxStepperRequest,
  inboxItemFits,
  inboxStepperFormat,
} from "./index.ts";

const elsewhere: InboxItem = {
  id: "acme:item:7",
  source: "acme",
  from: { kind: "agent", agent: "acme:ada", name: "Ada" },
  question: "Pick the launch date",
  options: [],
  answerElsewhere: { link: "https://acme.example/ACME/issues/ACME-7" },
  attachments: [],
  createdAt: "2026-11-25T10:00:00Z",
  state: { kind: "open" },
};

verifies("ports.agent-messaging-answer-elsewhere", () => {
  it("takes no answer for an item answered elsewhere", () => {
    const tries: InboxAnswer[] = [
      { kind: "reply", text: "Tomorrow" },
      { kind: "option", option: "tomorrow" },
      { kind: "answers", answers: [] },
    ];
    for (const answer of tries) {
      expect(answerFitsItem(elsewhere, answer)).toBe(false);
    }
    const { answerElsewhere: _link, ...here } = elsewhere;
    expect(answerFitsItem(here, { kind: "reply", text: "Tomorrow" })).toBe(true);
  });

  it("holds only an https link", () => {
    const linked = (link: string): InboxItem => ({ ...elsewhere, answerElsewhere: { link } });

    expect(inboxItemFits(elsewhere)).toBe(true);
    expect(inboxItemFits(linked("http://acme.example/ACME/issues/ACME-7"))).toBe(false);
    expect(inboxItemFits(linked("javascript:alert(1)"))).toBe(false);
    expect(inboxItemFits(linked("/ACME/issues/ACME-7"))).toBe(false);
    expect(inboxItemFits(linked("https://board@acme.example/ACME-7"))).toBe(false);
  });

  it("holds a site without a link, and takes no answer for it", () => {
    const named: InboxItem = { ...elsewhere, answerElsewhere: { site: "Paperclip" } };

    expect(inboxItemFits(named)).toBe(true);
    expect(answerFitsItem(named, { kind: "reply", text: "Tomorrow" })).toBe(false);
  });

  it("doesn't hold a blank or too long site, with or without a link", () => {
    const link = "https://acme.example/ACME/issues/ACME-7";
    for (const site of ["", "   ", "P".repeat(81)]) {
      expect(inboxItemFits({ ...elsewhere, answerElsewhere: { site } })).toBe(false);
      expect(inboxItemFits({ ...elsewhere, answerElsewhere: { link, site } })).toBe(false);
    }
    expect(inboxItemFits({ ...elsewhere, answerElsewhere: { link, site: "Paperclip" } })).toBe(
      true,
    );
  });

  it("doesn't let a site rescue a link that isn't https", () => {
    const link = "http://acme.example/ACME/issues/ACME-7";

    expect(inboxItemFits({ ...elsewhere, answerElsewhere: { link, site: "Paperclip" } })).toBe(
      false,
    );
  });

  it("doesn't hold an answerElsewhere that says nowhere", () => {
    expect(inboxItemFits({ ...elsewhere, answerElsewhere: {} })).toBe(false);
  });

  it("doesn't hold an item that also asks questions, an action or a stepper", () => {
    const question: InboxQuestion = {
      id: "date",
      prompt: "Which date?",
      selection: "single",
      options: [{ id: "monday", label: "Monday" }],
      required: true,
    };
    const action: InboxActionRequest = {
      definition: "acme.publish",
      version: 1,
      parameters: {},
      expires: "2026-11-26T10:00:00Z",
    };
    const stepper: InboxStepperRequest = {
      format: inboxStepperFormat,
      document: "{}",
      revision: "1",
      touches: [],
      changed: false,
    };

    expect(inboxItemFits(elsewhere)).toBe(true);
    expect(inboxItemFits({ ...elsewhere, questions: [question] })).toBe(false);
    expect(inboxItemFits({ ...elsewhere, questions: [] })).toBe(false);
    expect(inboxItemFits({ ...elsewhere, action })).toBe(false);
    expect(inboxItemFits({ ...elsewhere, stepper })).toBe(false);
    // Each holds together without `answerElsewhere`, so the rule above is what refuses it.
    const { answerElsewhere: _where, ...here } = elsewhere;
    expect(inboxItemFits({ ...here, questions: [question] })).toBe(true);
    expect(inboxItemFits({ ...here, action })).toBe(true);
    expect(inboxItemFits({ ...here, stepper })).toBe(true);
  });
});
