import type { Header } from "@halonicjs/toolscript";

import { plainText } from "../../messages/phrase.ts";
import { toolscriptMessages as words } from "../../messages/toolscript.ts";

/** `{input.repos[]}` reads as `<repos[]>` in a guide: a person fills it in, nothing is substituted. */
function readable(text: string): string {
  return text.replace(/\{input\.([A-Za-z0-9_]+(?:\[\])?)\}/g, "<$1>");
}

function touchesOf(header: Header, reference: string): string {
  const touched = header.touches?.[reference];
  if (touched === undefined) return "";
  const parts = Object.entries(touched).map(([field, value]) => `${field}: ${readable(value)}`);
  return ` (${parts.join(", ")})`;
}

function stepLines(header: Header): string[] {
  const perStep = header.guide?.perStep ?? {};
  const blocks = header.steps;
  if (blocks === undefined) {
    return header.uses.map((reference) => {
      const extra = perStep[reference];
      return `${reference}${touchesOf(header, reference)}${extra === undefined ? "" : `: ${readable(extra)}`}`;
    });
  }
  return blocks.map((block, index) => {
    const extra = perStep[String(index + 1)];
    const wording = extra === undefined ? "" : ` ${readable(extra)}`;
    if (block.kind === "browser") {
      return `Open ${block.url}. ${block.instructions.map(readable).join(" ")}${wording}`;
    }
    const extraByReference = perStep[block.ref];
    return `${block.ref}${extraByReference === undefined ? "" : `: ${readable(extraByReference)}`}${wording}`;
  });
}

/**
 * The manual guide of a ToolScript, made from its header alone, so it can
 * never say something the script doesn't do (HAL-17560, 1.1): the title, the
 * intro, the inputs to prepare and the numbered steps, one per reviewed
 * capability or block, with `guide.perStep` wording added. A secret input is
 * named, never given a value.
 *
 * @example
 * guideLines(header); // ["Sync release variables", "", "Changes <name> on each repository.", …]
 */
export function guideLines(header: Header): string[] {
  const inputs = Object.entries(header.inputs).map(([name, field]) =>
    `- ${name}${"secret" in field && field.secret === true ? ` ${plainText(words.secretInput().phrase)}` : ""}: ${field.description ?? ""}`.trimEnd(),
  );
  const steps = stepLines(header).map((line, index) => `${index + 1}. ${line}`);
  return [
    header.title,
    "",
    readable(header.guide?.intro ?? header.summary),
    "",
    `Risk: ${header.risk}`,
    ...(inputs.length === 0 ? [] : ["", plainText(words.guideInputsHeading().phrase), ...inputs]),
    "",
    plainText(words.guideStepsHeading().phrase),
    ...steps,
  ];
}
