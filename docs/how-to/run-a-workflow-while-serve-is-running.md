# Run a workflow while `halonic serve` is running

A workspace has one engine at a time. While `halonic serve` runs for a
workspace, it holds that engine, so `halonic run` can't open its own. On Linux
and macOS, `run` hands the run to the running `serve` instead: `serve` starts
it on its engine, and the run shows in the served Studio. When it waits for
you, it also shows in the Inbox there and on your paired phone.

## Start the run

1. Leave `halonic serve` running in its terminal.
2. In another terminal, in the same workspace folder, start the workflow as
   usual:

   ```sh
   halonic run support-reply --input examples/refund-question.json
   ```

3. `run` ends at once with exit code `0`:

   ```text
   ✓ Started in the running Studio as run 01jd8q.
   See where it is: halonic runs show 01jd8q
   ```

   `run` doesn't follow the run step by step. It goes on in `serve`. Answer
   what it waits for in the served Studio or on your phone, and see how far it
   got with `halonic runs show <run-id>`. The "Answer with:" line of
   `halonic runs show` doesn't work while `serve` runs.

`halonic run --json` gives the run's id as `run.id`.

`serve` checks the run as it checks one you start in the served Studio: the
workspace must be trusted on this computer, the run starts from the live
version, and an agent in Claude Code or Codex runs in the sandbox, unless it's
set to run on this computer. Before the started line, `run` prints the lines it
prints before a run of its own, such as "Your uncommitted changes aren't used.
Commit them to run them." and a `!` line for each agent that runs without the
sandbox.

`serve` asks nobody to trust an agent's instructions. When they aren't trusted
on this computer yet, the run ends refused: trust them with
`halonic trust instructions <agent>`, then run again.

## When `run` still asks you to stop `serve`

`run` keeps its refusal, "halonic serve is running for this workspace
(process 4242).", with the fix "Stop it with Ctrl C there, then run again.",
when:

- you give `--event`, `--harness` or `--follow`. `serve` can't take these: it
  gets only the workflow and its input;
- you're on Windows, where `run` can't reach `serve`;
- `serve` said when it started that `halonic serve pair` and
  `halonic serve devices` won't work. `run` reaches `serve` the same way;
- the `serve` that runs is from a Halonic version before this hand-over.

Stop `serve` with Ctrl C, run the workflow, then start `serve` again.

## When the run doesn't start

| `run` says | What to do |
| --- | --- |
| halonic serve didn't start the run: … | Fix what the reason names, then run again. Nothing ran. For "This workspace isn't trusted on this computer yet." or "This workspace changed since it was trusted on this computer.", trust it with `halonic trust`, then run again; `serve` needs no restart. |
| halonic serve didn't start the run: its live version has no such workflow. | Commit the workflow or make it live in Halonic Studio, then run again. |
| halonic serve couldn't start the run. | Start `serve` again with `--debug`, run again, and read why in `serve`'s terminal. |
| The input is too big to hand to the running Studio (over 4 KB). Nothing ran. | Stop `serve` with Ctrl C, then run again: `run` then runs it itself. |
| halonic serve didn't answer in time, so the run may have started there. | Check with `halonic runs list` before you run it again, so it doesn't run twice. |

Each of these ends with a non-zero exit code. The CLI reference lists every
`run` option: [`apps/cli/README.md`](../../apps/cli/README.md).
