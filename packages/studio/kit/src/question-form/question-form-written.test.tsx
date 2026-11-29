// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { click, render, unmountAll } from "../test/render.tsx";
import { answerLabels, type FormQuestion } from "./question-answers.ts";
import { QuestionForm } from "./question-form.tsx";

afterEach(unmountAll);

const repo: FormQuestion = {
  id: "repo",
  prompt: "Where does the code live?",
  selection: "single",
  required: true,
  allowOther: true,
  options: [{ id: "mono", label: "In the monorepo" }],
};

const phase: FormQuestion = {
  id: "phase",
  prompt: "What goes into phase 2?",
  selection: "multiple",
  required: false,
  options: [
    { id: "docs", label: "Docs" },
    { id: "tests", label: "Tests, namely…", freeText: true },
    { id: "extra", label: "Something else…", freeText: true },
  ],
};

// What Paperclip sends for a question with a custom answer: `allowOther` and a free-text option.
const custom: FormQuestion = {
  id: "host",
  prompt: "Where does it run?",
  selection: "single",
  required: false,
  allowOther: true,
  options: [
    { id: "laptop", label: "On a laptop" },
    { id: "paperclip_custom_answer", label: "Other", freeText: true },
  ],
};

function labelled(root: HTMLElement, text: string): HTMLInputElement {
  const label = [...root.querySelectorAll("label")].find((each) => each.textContent === text);
  const input = label?.querySelector("input");
  if (input == null) throw new Error(`no choice "${text}"`);
  return input;
}

function submit(root: HTMLElement): HTMLButtonElement {
  const found = [...root.querySelectorAll("button")].find((each) => each.textContent === "Submit");
  if (found === undefined) throw new Error("no Submit");
  return found;
}

function answerField(root: HTMLElement): HTMLTextAreaElement | null {
  const label = [...root.querySelectorAll("label")].find(
    (each) => each.textContent === "Your answer",
  );
  const id = label?.getAttribute("for");
  return id == null ? null : root.querySelector<HTMLTextAreaElement>(`textarea[id="${id}"]`);
}

async function type(field: HTMLTextAreaElement | null, text: string) {
  if (field === null) throw new Error("no Your answer field");
  await act(async () => {
    const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    setValue?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

verifies("kit.question-form-written", () => {
  it("adds Other to a question that allows it, and sends what is written for it", async () => {
    const onSubmit = vi.fn();
    const { container } = render(<QuestionForm questions={[repo]} onSubmit={onSubmit} />);
    expect(answerField(container)).toBeNull();

    await click(labelled(container, "Other"));
    expect(submit(container).getAttribute("aria-disabled")).toBe("true");
    await type(answerField(container), "  ");
    expect(submit(container).getAttribute("aria-disabled")).toBe("true");
    await type(answerField(container), "  A fork of the app ");
    await click(submit(container));

    expect(onSubmit).toHaveBeenCalledWith([
      { question: "repo", options: [], text: "A fork of the app" },
    ]);
  });

  it("shows one written choice for a question with Other and a free-text option", async () => {
    const onSubmit = vi.fn();
    const { container } = render(<QuestionForm questions={[custom]} onSubmit={onSubmit} />);
    const named = [...container.querySelectorAll("label")].map((each) => each.textContent);
    expect(named.filter((each) => each === "Other")).toHaveLength(1);

    await click(labelled(container, "Other"));
    // The field comes before Clear answer, so Tab reaches it straight after the choice.
    const clear = [...container.querySelectorAll("button")].find(
      (each) => each.textContent === "Clear answer",
    );
    const field = answerField(container);
    if (clear === undefined || field === null) throw new Error("no field or no Clear answer");
    expect(field.compareDocumentPosition(clear) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    await type(field, "In the cloud");
    await click(submit(container));

    expect(onSubmit).toHaveBeenCalledWith([
      { question: "host", options: ["paperclip_custom_answer"], text: "In the cloud" },
    ]);
  });

  it("once answered with text and no option, ticks the free-text option of such a question", () => {
    const answered = {
      answers: [{ question: "host", options: [], text: "In the cloud" }],
      at: new Date("2026-11-24T10:00:00Z"),
    };
    const { container } = render(
      <QuestionForm questions={[custom]} answered={answered} onSubmit={vi.fn()} />,
    );
    expect(labelled(container, "Other").checked).toBe(true);
    expect(answerField(container)?.value).toBe("In the cloud");
  });

  it("ticks the free-text option for text with no option, without Other allowed too", () => {
    const typed: FormQuestion = { ...custom, allowOther: false };
    const answered = {
      answers: [{ question: "host", options: [], text: "In the cloud" }],
      at: new Date("2026-11-24T10:00:00Z"),
    };
    const { container } = render(
      <QuestionForm questions={[typed]} answered={answered} onSubmit={vi.fn()} />,
    );
    expect(labelled(container, "Other").checked).toBe(true);
    expect(answerField(container)?.value).toBe("In the cloud");
  });

  it("once answered, shows no Other and no field for a question that takes no written answer", () => {
    const plain: FormQuestion = { ...repo, allowOther: false };
    const answered = {
      answers: [{ question: "repo", options: ["mono"], text: "Its source's own note" }],
      at: new Date("2026-11-24T10:00:00Z"),
    };
    const { container } = render(
      <QuestionForm questions={[plain]} answered={answered} onSubmit={vi.fn()} />,
    );
    expect(container.querySelectorAll("textarea")).toHaveLength(0);
    expect([...container.querySelectorAll("label")].map((each) => each.textContent)).toEqual([
      "In the monorepo",
    ]);
  });

  it("shows the field for a free-text option, and keeps one written choice per question", async () => {
    const onSubmit = vi.fn();
    const { container } = render(<QuestionForm questions={[repo, phase]} onSubmit={onSubmit} />);
    await click(labelled(container, "In the monorepo"));
    await click(labelled(container, "Docs"));
    const extra = labelled(container, "Something else…");
    await click(extra);
    expect(extra.checked).toBe(true);

    await click(labelled(container, "Tests, namely…"));
    expect(extra.checked).toBe(false);
    await type(answerField(container), "Load tests");
    await click(submit(container));

    expect(onSubmit).toHaveBeenCalledWith([
      { question: "repo", options: ["mono"] },
      { question: "phase", options: ["docs", "tests"], text: "Load tests" },
    ]);
  });

  it("once answered, shows the Other answer's text in a field that is off", () => {
    const answered = {
      answers: [{ question: "repo", options: [], text: "A fork of the app" }],
      at: new Date("2026-11-24T10:00:00Z"),
    };
    const { container } = render(
      <QuestionForm questions={[repo]} answered={answered} onSubmit={vi.fn()} />,
    );
    expect(labelled(container, "Other").checked).toBe(true);
    expect(answerField(container)?.value).toBe("A fork of the app");
    expect(answerField(container)?.disabled).toBe(true);
    expect(answerLabels([repo], answered.answers)).toEqual(["A fork of the app"]);
  });
});
