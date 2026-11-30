# Decision: the Configuration counters count the harness model error

- Approval: HAL-20235, the follow-up Julian asked for in the review of halonic-com/halonic#6711 (HAL-18930); Liam approves this note in review
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:nyF2/zHatdPDEcfudlUU/WUQ39GN3IPe64lJWylWlz/7XIunUPAMJytZS+FAab5OLYMdIU18rMWSk1NUzfg4Cg==
- Task: HAL-20235

## What changes

The requirement `agents.configuration.error-counts` used to count, on the Model page, only a model that
isn't an alias of the agent's hub. It now also counts the error the Model page shows since #6711 for an
alias whose provider the agent's harness can't call, as the host tells it ("This model can't be used with
Codex. Choose another." and the Claude Code and OpenCode sentences). The page shows one error at most, so
the counter stays at 1 when both hold. Where the host can't tell, nothing more is counted.

## Why

`halonic run` refuses such an agent, and the Model page shows the error under the picker, but without a
counter nothing on the agent's page points the person to it before they open Model. The counters now
follow the same checks the page shows, which is what the requirement promises for every other error.

## Covers

- agents.configuration.error-counts
