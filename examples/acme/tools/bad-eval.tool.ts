import type { UserContext } from "@halonicjs/toolscript";

export const header = {
  format: "halonic.toolscript/1",
  id: "acme.bad-eval",
  version: 1,
  audience: "user",
  title: "Run text as code",
  summary: "A script the profile refuses: it calls eval.",
  risk: "routine",
  inputs: { text: { type: "string", pattern: "^.{1,200}$", description: "Some text." } },
  uses: [],
} as const;

export async function run(ctx: UserContext<typeof header>): Promise<void> {
  eval(ctx.input.text);
}
