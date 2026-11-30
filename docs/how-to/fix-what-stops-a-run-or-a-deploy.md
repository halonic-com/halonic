# Fix what stops a run or a deploy

Short answers for the messages that hold a run back in Halonic Studio, and for
a deploy that stops. Each section says what you see, why, and what to do.

## "Getting runs ready…"

**What you see:** the first item in the status bar says "Getting runs ready…"
with the time waited, from 2 seconds. When it's done the item goes, and screen
readers hear "Runs and the assistant are ready".

**Why:** Studio starts the agent host, the part that runs agents inside the
sandbox, after the window opens. You can open a folder or the demo while it
starts. Runs and the assistant wait for it.

**What to do:** wait. Run's **Start run** and **Run now**, Try it's **Send**,
a reply's buttons and **Try again** stay on. If you press one early, it shows
busy with "Getting runs ready…" and **Cancel**, and starts by itself once the
sandbox check passes. It also starts if the check itself can't run; the run
still never goes without the sandbox.

If the check refuses, nothing starts. Focus moves to the can't-run message,
which says what to fix, and a message you typed stays in the box. While the
can't-run message shows, **Try again** stays in its place and does nothing; the
message's first line is its reason. It is left out only while a line that comes
before the sandbox shows (a held message, or an agent harness that isn't
installed or is too old). See
[The sandbox's limits](../security/sandbox.md).

## "The sandbox hasn't updated yet"

**What you see:** on Windows, Settings › Agent sandbox says "The sandbox hasn't
updated yet. Agents run on its current version until it does." or "The sandbox
hasn't updated yet. Agents can't run until it does.", with **Try again**. Only
the log says "sandbox update waiting".

**Why:** Halonic updated, but the sandbox's runtime in WSL couldn't update.
Agents still run if the old runtime is new enough for this version of Halonic.
Otherwise they stay stopped until it updates.

**What to do:** press **Try again**. It runs the update again, shows
"Updating…", and checks the sandbox again when it's done. This is in the
desktop app only.

## A deploy stops with an error

**What you see:** `halonic deploy` stops before it uploads anything and lists
each error with its file, line and code, never the value. With one error it
says "Fix it (halonic validate shows where), commit, then run again." With
several it gives one line each and says "Fix them".

**Why:** a deploy sends the last commit. If a file in it has an error, such as
a pasted key, the deploy refuses it and doesn't upload the file. The key is
already in your commit, though, and fixing the file in a new commit keeps it in
the history. Move it into a secret and always replace the key at its provider.

**What to do:** run `halonic validate` to see where, fix the files, commit, and
run `halonic deploy` again.

## `value-looks-like-key`: keys can't go in a file

Halonic refuses a key in these places, and says the file, line and code:

- a provider's `baseUrl`, including its password and its query, even if the
  key is written as `%2B`, `%2F` or `%3D`;
- a model alias's `params`;
- an agent's `params`;
- `assistant.params` in `workspace.yaml`.

Keep the key in a secret and refer to it by name. See
[Model calls through a proxy](model-calls-through-a-proxy.md). Never put a user name or
password in an address: `halonic trust` refuses it ("the address has a user name
or password in it").
