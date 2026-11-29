// @vitest-environment jsdom
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { click, render, unmountAll } from "../test/render.tsx";
import { answerLabels, type FormQuestion } from "./question-answers.ts";
import { QuestionForm } from "./question-form.tsx";

afterEach(unmountAll);

const rejectReason = "Why are you rejecting this?";

/** One item of a verdict card, as the Paperclip provider maps it: Reject needs a reason. */
function verdict(id: string, prompt: string): FormQuestion {
  return {
    id,
    prompt,
    selection: "single",
    required: false,
    options: [
      { id: "approve", label: "Approve" },
      { id: "reject", label: "Reject", noteRequired: true, noteLabel: rejectReason },
      // A verdict a card lists in `requireReasonOn` has no note label of its own.
      { id: "defer", label: "Defer", noteRequired: true },
    ],
  };
}

const intro = verdict("intro", "Intro page");
const pricing = verdict("pricing", "Pricing page");

function labelled(root: Element, text: string): HTMLInputElement {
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

/** The text of the line that says why Submit is off. */
function submitHint(root: HTMLElement): string | undefined {
  const ids = submit(root).getAttribute("aria-describedby")?.split(" ") ?? [];
  return ids.map((id) => root.querySelector(`[id="${id}"]`)?.textContent).join(" ");
}

function noteField(root: HTMLElement): HTMLTextAreaElement {
  const field = root.querySelector("textarea");
  if (field === null) throw new Error("no note field");
  return field;
}

/** The visible label of a written field, without the kit's "Required" beside it. */
function labelOf(root: HTMLElement, field: HTMLTextAreaElement): string | undefined {
  return root.querySelector(`label[for="${field.id}"]`)?.textContent.replace(" Required", "");
}

async function type(field: HTMLTextAreaElement, text: string) {
  await act(async () => {
    const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    setValue?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

verifies("kit.question-form-note", () => {
  it("asks for the note a pick needs, and sends it with that pick", async () => {
    const onSubmit = vi.fn();
    const { container } = render(<QuestionForm questions={[intro]} onSubmit={onSubmit} />);
    expect(container.querySelector("textarea")).toBeNull();

    await click(labelled(container, "Reject"));
    const note = noteField(container);
    expect(labelOf(container, note)).toBe(rejectReason);
    expect(note.getAttribute("aria-required")).toBe("true");
    expect(submit(container).getAttribute("aria-disabled")).toBe("true");
    expect(submitHint(container)).toBe("Write your answer to submit.");

    await type(note, "   ");
    expect(submit(container).getAttribute("aria-disabled")).toBe("true");
    await type(note, "  Add the install step ");
    expect(submit(container).getAttribute("aria-disabled")).not.toBe("true");
    await click(submit(container));
    expect(onSubmit).toHaveBeenCalledWith([
      { question: "intro", options: ["reject"], text: "Add the install step" },
    ]);
  });

  it("drops the note once another option is picked, so it is never sent", async () => {
    const onSubmit = vi.fn();
    const { container } = render(<QuestionForm questions={[intro]} onSubmit={onSubmit} />);
    await click(labelled(container, "Reject"));
    await type(noteField(container), "Add the install step");

    // Defer needs a note too: Reject's reason must not become Defer's.
    await click(labelled(container, "Defer"));
    expect(noteField(container).value).toBe("");
    expect(submit(container).getAttribute("aria-disabled")).toBe("true");

    await click(labelled(container, "Approve"));
    expect(container.querySelector("textarea")).toBeNull();
    await click(submit(container));
    expect(onSubmit).toHaveBeenCalledWith([{ question: "intro", options: ["approve"] }]);

    await click(labelled(container, "Reject"));
    expect(noteField(container).value).toBe("");
  });

  it("keeps one written choice per question, and starts a note option's field empty", async () => {
    const onSubmit = vi.fn();
    const phase: FormQuestion = {
      id: "phase",
      prompt: "What goes into phase 2?",
      selection: "multiple",
      required: false,
      options: [
        { id: "docs", label: "Docs" },
        { id: "tests", label: "Tests, namely…", freeText: true },
        { id: "cut", label: "Cut scope", noteRequired: true, noteLabel: "What is cut?" },
      ],
    };
    const { container } = render(<QuestionForm questions={[phase]} onSubmit={onSubmit} />);
    await click(labelled(container, "Docs"));
    const tests = labelled(container, "Tests, namely…");
    await click(tests);
    await type(noteField(container), "Load tests");

    // The pick moves to the note option: it is the one written choice now, with its own text.
    await click(labelled(container, "Cut scope"));
    expect(tests.checked).toBe(false);
    expect(container.querySelectorAll("textarea")).toHaveLength(1);
    expect(labelOf(container, noteField(container))).toBe("What is cut?");
    expect(noteField(container).value).toBe("");
    expect(submit(container).getAttribute("aria-disabled")).toBe("true");

    await type(noteField(container), "The export");
    await click(submit(container));
    expect(onSubmit).toHaveBeenCalledWith([
      { question: "phase", options: ["docs", "cut"], text: "The export" },
    ]);
  });

  it("names each note field by its label, then its question", async () => {
    const { container } = render(<QuestionForm questions={[intro, pricing]} onSubmit={vi.fn()} />);
    const [first, second] = container.querySelectorAll("fieldset");
    if (first === undefined || second === undefined) throw new Error("the form asks 2 questions");
    await click(labelled(first, "Reject"));
    await click(labelled(second, "Defer"));

    const [reason, deferred] = container.querySelectorAll("textarea");
    if (reason === undefined || deferred === undefined) throw new Error("no note fields");
    expect(labelOf(container, reason)).toBe(rejectReason);
    expect(reason.getAttribute("aria-label")).toBe(`${rejectReason} Intro page`);
    // An option with no note label of its own gets the form's own words.
    expect(labelOf(container, deferred)).toBe("Your answer");
    expect(deferred.getAttribute("aria-label")).toBe("Your answer to Pricing page");
  });

  it("once answered, shows the note it was sent with, unavailable", () => {
    const answers = [{ question: "intro", options: ["reject"], text: "Add the install step" }];
    const { container } = render(
      <QuestionForm
        questions={[intro]}
        answered={{ answers, at: new Date(2026, 10, 24) }}
        onSubmit={vi.fn()}
      />,
    );
    const note = noteField(container);
    expect(note.value).toBe("Add the install step");
    expect(note.disabled).toBe(true);
    expect(labelled(container, "Reject").checked).toBe(true);
    expect(answerLabels([intro], answers)).toEqual(["Reject", "Add the install step"]);
  });
});
