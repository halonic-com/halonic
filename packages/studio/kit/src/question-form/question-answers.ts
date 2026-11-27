// The kit doesn't depend on the ports, so these shapes are the parts of an inbox item's
// questions and answers it reads; `InboxQuestion` and `InboxQuestionAnswer` fit them as they are.

/**
 * One question a card asks: its prompt (Markdown), its options, and whether one or several are
 * picked. With `allowOther`, it offers an extra "Other" choice answered in writing; an option
 * with `freeText` is answered in writing too. Only `true` counts for either. A question with
 * both, as Paperclip sends them, shows no extra "Other": its `freeText` option is the written
 * choice (see {@link offersOther}). An option with `noteRequired`, such as a verdict's Reject,
 * needs a note written with it: its field is labelled `noteLabel` (see {@link noteOptionOf}).
 */
export interface FormQuestion {
  readonly id: string;
  readonly prompt: string;
  readonly selection: "single" | "multiple";
  readonly options: readonly {
    readonly id: string;
    readonly label: string;
    readonly freeText?: boolean | undefined;
    readonly noteRequired?: boolean | undefined;
    readonly noteLabel?: string | undefined;
  }[];
  readonly required: boolean;
  readonly allowOther?: boolean | undefined;
}

/**
 * The options picked for one {@link FormQuestion}, by ID, in the order offered, and the written
 * answer of its "Other" choice or its picked `freeText` option, or the note of a picked option
 * that needs one.
 */
export interface FormAnswer {
  readonly question: string;
  readonly options: readonly string[];
  readonly text?: string;
}

/**
 * What the form holds while the person answers: each question's picks, by option ID or
 * {@link otherChoice}, and what is written for its written-text choice.
 */
export interface FormPicks {
  readonly picked: ReadonlyMap<string, ReadonlySet<string>>;
  readonly written: ReadonlyMap<string, string>;
}

/** The "Other" choice among a question's picks. No source names an option this way. */
export const otherChoice = "halonic:other";

/**
 * Each option picked for a card's questions, by its label, in the order answered, each followed
 * by the entry's written answer when it has one. An ID the card no longer offers shows as
 * itself, so nothing picked goes missing from the record.
 *
 * @example
 * answerLabels(questions, [{ question: "repo", options: ["separate"] }]); // ["Separate repo"]
 */
export function answerLabels(
  questions: readonly FormQuestion[] | undefined,
  answers: readonly FormAnswer[],
): string[] {
  return answers.flatMap((each) => {
    const offered = questions?.find((question) => question.id === each.question)?.options;
    const labels = each.options.map(
      (id) => offered?.find((option) => option.id === id)?.label ?? id,
    );
    return each.text === undefined ? labels : [...labels, each.text];
  });
}

/**
 * The answer a form sends from what is picked: one entry per question with a pick, in the order
 * asked, its options in the order offered, with what is written when a written-text choice is
 * picked.
 */
export function formAnswers(questions: readonly FormQuestion[], picks: FormPicks): FormAnswer[] {
  return questions.flatMap((question) => {
    const chosen = picks.picked.get(question.id) ?? new Set<string>();
    const options = question.options.map((option) => option.id).filter((id) => chosen.has(id));
    const text = writesIn(question, chosen) ? writtenText(picks, question.id) : "";
    if (text !== "") return [{ question: question.id, options, text }];
    return options.length === 0 ? [] : [{ question: question.id, options }];
  });
}

/**
 * What still keeps the form from being sent: `"pick"` while a required question has no pick,
 * else `"written"` while a picked written-text choice has only blank text, else `undefined`,
 * and the form can be sent. A missing pick comes first, since the person may not have seen that
 * question yet.
 */
export function missingAnswer(
  questions: readonly FormQuestion[],
  picks: FormPicks,
): "pick" | "written" | undefined {
  let missing: "written" | undefined;
  for (const question of questions) {
    const chosen = picks.picked.get(question.id) ?? new Set<string>();
    if (writesIn(question, chosen)) {
      if (writtenText(picks, question.id) === "") missing = "written";
    } else if (question.required && !question.options.some((option) => chosen.has(option.id))) {
      return "pick";
    }
  }
  return missing;
}

/**
 * Whether the form adds its own "Other" choice: the question allows it and no option is
 * `freeText`. Paperclip sends `allowOther` together with a free-text option, itself labelled
 * "Other" by default, so adding one would show two ways to write an answer.
 */
export function offersOther(question: FormQuestion): boolean {
  return question.allowOther === true && !question.options.some(isFreeText);
}

/**
 * Whether a question's picks include a written-text choice: "Other", a `freeText` option, or an
 * option that needs a note.
 */
export function writesIn(question: FormQuestion, chosen: ReadonlySet<string>): boolean {
  if (offersOther(question) && chosen.has(otherChoice)) return true;
  return question.options.some((option) => isWrittenOption(option) && chosen.has(option.id));
}

/**
 * The picked option that needs a note, the first one offered, or none.
 *
 * @example
 * noteOptionOf(verdictQuestion, new Set(["reject"])); // the Reject option, which needs a reason
 */
export function noteOptionOf(
  question: FormQuestion,
  chosen: ReadonlySet<string> | undefined,
): FormQuestion["options"][number] | undefined {
  return question.options.find(
    (option) => option.noteRequired === true && chosen?.has(option.id) === true,
  );
}

/**
 * The form's picks after a question's choices change. A note belongs to the option it was
 * written for, so once another option that needs a note, or none, is picked, what was written is
 * dropped: a reason for Reject is never sent with another verdict, nor shown again.
 */
export function withChoices(
  picks: FormPicks,
  question: FormQuestion,
  chosen: ReadonlySet<string>,
): FormPicks {
  const picked = new Map(picks.picked).set(question.id, chosen);
  if (noteOptionOf(question, picks.picked.get(question.id)) === noteOptionOf(question, chosen)) {
    return { ...picks, picked };
  }
  const written = new Map(picks.written);
  written.delete(question.id);
  return { picked, written };
}

/**
 * The picks after a multiple-select question's choice is ticked or unticked. A question takes at
 * most one written-text choice, since its one written answer can't say which it belongs to, so
 * ticking one unticks any other.
 */
export function toggledChoice(
  question: FormQuestion,
  chosen: ReadonlySet<string>,
  choice: string,
  on: boolean,
): ReadonlySet<string> {
  const next = new Set(chosen);
  if (!on) {
    next.delete(choice);
    return next;
  }
  if (isWrittenChoice(question, choice)) {
    for (const each of chosen) if (isWrittenChoice(question, each)) next.delete(each);
  }
  next.add(choice);
  return next;
}

/**
 * An answered card's picks. Text with no `freeText` option picked is an "Other" answer: it shows
 * as the form's "Other", or as the question's first `freeText` option when the form offers no
 * "Other" of its own, which is how a card answered in Paperclip reads back.
 */
export function picksFrom(
  questions: readonly FormQuestion[],
  answers: readonly FormAnswer[],
): FormPicks {
  const picked = new Map<string, ReadonlySet<string>>();
  const written = new Map<string, string>();
  for (const each of answers) {
    const chosen = new Set(each.options);
    const question = questions.find((asked) => asked.id === each.question);
    if (each.text !== undefined && question !== undefined && !writesIn(question, chosen)) {
      const written = question.options.find(isFreeText)?.id;
      if (written !== undefined) chosen.add(written);
      else if (offersOther(question)) chosen.add(otherChoice);
    }
    picked.set(each.question, chosen);
    if (each.text !== undefined) written.set(each.question, each.text);
  }
  return { picked, written };
}

function isFreeText(option: FormQuestion["options"][number]): boolean {
  return option.freeText === true;
}

function isWrittenOption(option: FormQuestion["options"][number]): boolean {
  return option.freeText === true || option.noteRequired === true;
}

function isWrittenChoice(question: FormQuestion, choice: string): boolean {
  if (choice === otherChoice) return true;
  return question.options.some((option) => option.id === choice && isWrittenOption(option));
}

function writtenText(picks: FormPicks, question: string): string {
  return (picks.written.get(question) ?? "").trim();
}
