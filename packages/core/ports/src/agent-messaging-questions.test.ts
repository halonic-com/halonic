import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import {
  answerFitsItem,
  type InboxItem,
  type InboxItemOption,
  type InboxQuestionAnswer,
  inboxItemFits,
} from "./index.ts";

const plain: InboxItem = {
  id: "acme:item:1",
  source: "acme",
  from: { kind: "agent", agent: "acme:ada", name: "Ada" },
  question: "Three open decisions",
  options: [
    { id: "yes", label: "Yes" },
    { id: "no", label: "No" },
  ],
  attachments: [],
  createdAt: "2026-11-24T10:00:00Z",
  state: { kind: "open" },
};

const asking: InboxItem = {
  ...plain,
  options: [],
  questions: [
    {
      id: "repo",
      prompt: "Where does the code live?",
      selection: "single",
      required: true,
      options: [
        { id: "separate", label: "A separate repo" },
        { id: "mono", label: "The monorepo" },
      ],
    },
    {
      id: "phase",
      prompt: "What goes into phase 2?",
      selection: "multiple",
      required: false,
      options: [
        { id: "tests", label: "Tests" },
        { id: "docs", label: "Docs" },
      ],
    },
  ],
};

function answers(...each: InboxQuestionAnswer[]) {
  return { kind: "answers", answers: each } as const;
}

verifies("ports.agent-messaging-questions", () => {
  it("takes an answer for each question, several options for a multiple-select one", () => {
    const both = answers(
      { question: "repo", options: ["separate"] },
      { question: "phase", options: ["tests", "docs"] },
    );

    expect(answerFitsItem(asking, both)).toBe(true);
    expect(answerFitsItem(asking, answers({ question: "repo", options: ["mono"] }))).toBe(true);
  });

  it("refuses a required question left out, or answered with nothing", () => {
    expect(answerFitsItem(asking, answers({ question: "phase", options: ["tests"] }))).toBe(false);
    expect(answerFitsItem(asking, answers({ question: "repo", options: [] }))).toBe(false);
  });

  it("refuses two options for a single-select question, or one picked twice", () => {
    const two = answers({ question: "repo", options: ["separate", "mono"] });
    const twice = answers(
      { question: "repo", options: ["mono"] },
      { question: "phase", options: ["docs", "docs"] },
    );

    expect(answerFitsItem(asking, two)).toBe(false);
    expect(answerFitsItem(asking, twice)).toBe(false);
  });

  it("refuses a question named twice, a question not asked, or an option not offered", () => {
    const repeated = answers(
      { question: "repo", options: ["mono"] },
      { question: "repo", options: ["mono"] },
    );
    const unknown = answers(
      { question: "repo", options: ["mono"] },
      { question: "colour", options: ["blue"] },
    );
    const notOffered = answers({ question: "repo", options: ["elsewhere"] });

    expect(answerFitsItem(asking, repeated)).toBe(false);
    expect(answerFitsItem(asking, unknown)).toBe(false);
    expect(answerFitsItem(asking, notOffered)).toBe(false);
  });

  it("takes only answers for an item with questions, and never for one without", () => {
    expect(answerFitsItem(asking, { kind: "option", option: "separate" })).toBe(false);
    expect(answerFitsItem(asking, { kind: "reply", text: "Later" })).toBe(false);
    expect(answerFitsItem(plain, answers({ question: "repo", options: ["mono"] }))).toBe(false);
    expect(answerFitsItem(plain, { kind: "option", option: "yes" })).toBe(true);
  });

  it("takes only an action-result for an item with both an action and questions", () => {
    const action = {
      definition: "acme.invite",
      version: 1,
      parameters: {},
      expires: "2026-11-25T10:00:00Z",
    };
    const both: InboxItem = { ...asking, action };
    const declined = { kind: "action-result", outcome: "declined", steps: [] } as const;
    expect(answerFitsItem(both, declined)).toBe(true);
    expect(answerFitsItem(both, answers({ question: "repo", options: ["mono"] }))).toBe(false);
  });

  it("takes a whole-item option next to the questions, with the note it needs", () => {
    const rejectable: InboxItem = {
      ...asking,
      options: [{ id: "reject", label: "Reject", noteRequired: true }],
    };
    const reject = { kind: "option", option: "reject" } as const;

    expect(answerFitsItem(rejectable, { ...reject, note: "Not this week" })).toBe(true);
    expect(answerFitsItem(rejectable, reject)).toBe(false);
    expect(answerFitsItem(rejectable, { ...reject, note: "  " })).toBe(false);
    expect(answerFitsItem(rejectable, { kind: "option", option: "separate" })).toBe(false);
    expect(answerFitsItem(rejectable, answers({ question: "repo", options: ["mono"] }))).toBe(true);
  });

  it("holds an item whose preselected options are ones its question offers", () => {
    const [repo, phase] = asking.questions ?? [];
    if (repo === undefined || phase === undefined)
      throw new Error("the fixture asks two questions");
    const withPicks = (repoPicks: string[], phasePicks: string[]): InboxItem => ({
      ...asking,
      questions: [
        { ...repo, preselected: repoPicks },
        { ...phase, preselected: phasePicks },
      ],
    });

    expect(inboxItemFits(withPicks(["mono"], ["tests", "docs"]))).toBe(true);
    expect(inboxItemFits(withPicks(["mono", "separate"], []))).toBe(false);
    expect(inboxItemFits(withPicks([], ["elsewhere"]))).toBe(false);
    expect(inboxItemFits(withPicks([], ["docs", "docs"]))).toBe(false);
  });

  it("takes an Other answer's text instead of an option, for a question that allows it", () => {
    const other = withOther(true);
    const fork = { question: "repo", options: [], text: "A fork" };

    expect(answerFitsItem(other, answers(fork))).toBe(true);
    expect(answerFitsItem(other, answers({ ...fork, text: "  " }))).toBe(false);
    expect(answerFitsItem(other, answers({ ...fork, options: ["mono"] }))).toBe(false);
    expect(answerFitsItem(other, answers({ ...mono, text: "  " }))).toBe(true);
    expect(answerFitsItem(withOther(false), answers(fork))).toBe(false);
    expect(answerFitsItem(withOther(false), answers({ ...fork, options: ["mono"] }))).toBe(true);
  });

  it("takes the text with the free-text option or with no option, for a question with both", () => {
    const both = withOther(true, { id: "other", label: "Other", freeText: true });
    const picked = { question: "repo", options: ["other"], text: "A fork" };

    expect(answerFitsItem(both, answers(picked))).toBe(true);
    expect(answerFitsItem(both, answers({ ...picked, options: [] }))).toBe(true);
    expect(answerFitsItem(both, answers({ ...picked, text: " " }))).toBe(false);
    expect(answerFitsItem(both, answers({ ...picked, options: ["mono"] }))).toBe(false);
  });

  it("takes text with one picked free-text option, and refuses it blank or with two", () => {
    const freeText = withFreeTextPhase();
    const tests = { question: "phase", options: ["tests"] };
    const both = { question: "phase", options: ["tests", "other"], text: "A demo" };

    expect(answerFitsItem(freeText, answers(mono, { ...tests, text: "Load tests" }))).toBe(true);
    expect(answerFitsItem(freeText, answers(mono, tests))).toBe(false);
    expect(answerFitsItem(freeText, answers(mono, { ...tests, text: " " }))).toBe(false);
    expect(answerFitsItem(freeText, answers(mono, both))).toBe(false);
  });
});

const mono = { question: "repo", options: ["mono"] };

function withOther(allowOther: boolean, ...extra: InboxItemOption[]): InboxItem {
  const [repo, phase] = asking.questions ?? [];
  if (repo === undefined || phase === undefined) throw new Error("the fixture asks two questions");
  const options = [...repo.options, ...extra];
  return { ...asking, questions: [{ ...repo, options, allowOther }, phase] };
}

function withFreeTextPhase(): InboxItem {
  const [repo, phase] = asking.questions ?? [];
  if (repo === undefined || phase === undefined) throw new Error("the fixture asks two questions");
  const options = [
    { id: "tests", label: "Tests", freeText: true },
    { id: "other", label: "Something else", freeText: true },
  ];
  return { ...asking, questions: [repo, { ...phase, options }] };
}
