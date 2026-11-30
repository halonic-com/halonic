import type { AgentContext } from "@halonicjs/toolscript";

export const header = {
  format: "halonic.toolscript/1",
  id: "acme.comment-on-task",
  version: 1,
  audience: "agent",
  title: "Comment on a task",
  summary: "Posts one comment on a task.",
  risk: "routine",
  inputs: {
    task: { type: "string", pattern: "^ACME-[0-9]{1,6}$", description: "The task." },
    text: { type: "string", pattern: "^.{1,500}$", description: "The comment." },
  },
  uses: ["acme.comment@1"],
  tool: { name: "comment_on_task", description: "Posts one comment on a task." },
  examples: [
    {
      name: "one comment",
      input: { task: "ACME-12", text: "Done." },
      calls: [{ capability: "acme.comment@1", arguments: { task: "ACME-12", text: "Done." } }],
    },
  ],
} as const;

export async function run(ctx: AgentContext<typeof header>): Promise<void> {
  await ctx.acme.comment({ task: ctx.input.task, text: ctx.input.text });
}
