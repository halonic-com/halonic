import type { UserContext } from "@halonicjs/toolscript";

export const header = {
  format: "halonic.toolscript/1",
  id: "acme.sync-release-variables",
  version: 1,
  audience: "user",
  title: "Sync release variables",
  summary: "Sets one variable on each listed repository.",
  risk: "admin",
  inputs: {
    repos: {
      type: "list",
      items: { type: "string", pattern: "^acme/[a-z-]{1,40}$" },
      max: 10,
      description: "The repositories to change.",
    },
    name: { type: "string", pattern: "^[A-Z_]{1,40}$", description: "The variable's name." },
  },
  uses: ["acme.set-variable@1"],
  touches: { "acme.set-variable@1": { repo: "{input.repos[]}", name: "{input.name}" } },
  guide: {
    intro: "Changes {input.name} on each repository.",
    perStep: { "acme.set-variable@1": "Set {input.name} on {input.repos[]}." },
  },
  examples: [
    {
      name: "two repositories",
      input: { repos: ["acme/web", "acme/api"], name: "RELEASE_CHANNEL" },
      calls: [
        {
          capability: "acme.set-variable@1",
          arguments: { repo: "acme/web", name: "RELEASE_CHANNEL" },
        },
        {
          capability: "acme.set-variable@1",
          arguments: { repo: "acme/api", name: "RELEASE_CHANNEL" },
        },
      ],
    },
  ],
} as const;

export async function run(ctx: UserContext<typeof header>): Promise<void> {
  for (const repo of ctx.input.repos) {
    await ctx.acme.setVariable({ repo, name: ctx.input.name });
  }
}
