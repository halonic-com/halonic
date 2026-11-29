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
  // While the form can still be answered, the label also shows the kit's "Required".
  const label = [...root.querySelectorAll("label")].find((each) =>
    ["Your answer", "Your answer Required"].includes(each.textContent),
  );
  const id = label?.getAttribute("for");
  return id == null ? null : root.querySelector<HTMLTextAreaElement>(`textarea[id="${id}"]`);
}

/** The text of the line that says why Submit is off. */
function submitHint(root: HTMLElement): string | undefined {
  const ids = submit(root).getAttribute("aria-describedby")?.split(" ") ?? [];
  return ids.map((id) => root.querySelector(`[id="${id}"]`)?.textContent).join(" ");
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
    expect(answerField(container)?.getAttribute("aria-required")).toBeNull();
  });

  it("names each Your answer field by its question, and marks it required", async () => {
    const reviewer: FormQuestion = { ...repo, id: "reviewer", prompt: "Who **reviews** it?" };
    const { container } = render(<QuestionForm questions={[repo, reviewer]} onSubmit={vi.fn()} />);
    for (const fieldset of container.querySelectorAll("fieldset")) {
      await click(labelled(fieldset, "Other"));
    }

    const fields = [...container.querySelectorAll("textarea")];
    expect(fields.map((each) => each.getAttribute("aria-label"))).toEqual([
      "Your answer to Where does the code live?",
      "Your answer to Who reviews it?",
    ]);
    expect(fields.map((each) => each.getAttribute("aria-required"))).toEqual(["true", "true"]);
    // What is seen stays "Your answer", which the spoken name starts with (WCAG 2.5.3).
    const seen = fields.map(
      (each) => container.querySelector(`label[for="${each.id}"]`)?.firstChild?.textContent,
    );
    expect(seen).toEqual(["Your answer", "Your answer"]);
  });

  it("says to write the answer when a blank Your answer field is all that keeps Submit off", async () => {
    // The blank field's question is asked first, so only the rule puts the missing pick first.
    const { container } = render(<QuestionForm questions={[phase, repo]} onSubmit={vi.fn()} />);
    await click(labelled(container, "Tests, namely…"));
    expect(submitHint(container)).toBe("Answer each question to submit.");

    await click(labelled(container, "In the monorepo"));
    expect(submit(container).getAttribute("aria-disabled")).toBe("true");
    expect(submitHint(container)).toBe("Write your answer to submit.");
    expect(container.textContent).not.toContain("Answer each question to submit.");

    await type(answerField(container), "Load tests");
    expect(submit(container).getAttribute("aria-disabled")).toBeNull();
    expect(container.textContent).not.toContain("Write your answer to submit.");
  });
});
