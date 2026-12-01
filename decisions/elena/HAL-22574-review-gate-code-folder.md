# Decision: the review gate opens for a kind's place in a code folder's `.halonic/`

- Approval: HAL-22568, plan approved by Liam (decision 7); Liam signs this note in review, with the security reviewer
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:3Q3I3CRL/oUJk9rGRpEYcw7t1TxRC76GeAOFaiyHsTMTFmJoVTzy6v8ZB1XQG7kDeG6INDrThZ+u55HdGcLCBQ==

## What changes

`app.assistant-no-git-or-halonic` gains the code-folder case: in a folder without `workspace.yaml`
at its root, the assistant may write a file that `placeOf` gives a kind for inside the root
`.halonic/`, spelled exactly so (such as `.halonic/agents/clerk.agent.yaml`). Everything else under
`.halonic/` stays refused in every mode: Halonic's own data (`OWN_DATA_FOLDERS`: `review`,
`proposals`, `briefs`, `staging`), a hub's own `.halonic/`, `.git` anywhere, any other spelling that
opens as `.halonic`, and any file there that no kind places. Three examples are added.

`app.assistant-untrusted-items-only` gains one sentence: in a code folder, the item files are the
kinds' places in `.halonic/`, and a file outside it is code, refused while untrusted even where a
project would hold an item (`agents/clerk.agent.yaml` at the root). One example is added. This
narrows what an untrusted code folder allows.

## Why

Rail flows line 18 (HAL-20673): Home's "Add an agent to this folder" starts an assistant chat that
makes an agent in a code folder, and the approved plan keeps a code folder's items in its
`.halonic/` (HAL-22570). Without this the assistant's `propose_file` refuses that path.

## What does not change

A workspace project: its `.halonic/` is refused as before, and every existing test of both
requirements stays as it is. The layout defaults to a workspace project, so a host that passes none
keeps today's gate. Accepting a run's proposal never passes a layout and still refuses everything
under `.halonic/`. The sandbox's `.halonic` deny and `.halonic/review` staying unversioned are not
touched.

## Covers

- app.assistant-no-git-or-halonic
- app.assistant-untrusted-items-only
