# runtime.worker-work-files

- Status: active
- Since: unreleased
- Source: HAL-18240, plan v2 approved on the task

The Worker shall copy, before a harness step's program starts, the agent's working folder (the one its kept agent file names, or `files/agents/<id>`) from the snapshot this Worker version serves into the run container's `/work`, taking the files that `cloudflare-storage.work-files` chooses, under the names it gives them. It shall read every file whole, each checked against the snapshot's manifest, and check the caps before it writes any file, so a run over a cap, or with a file that doesn't match the snapshot or is missing, fails with `harness-start-failed` before its program starts, with nothing copied. That error shall give counts and bytes only, never a file's name. It shall write each file as a plain file under `/work` through the session writer, which refuses a path under a symlinked folder and replaces, never follows, a link at a file's place. The copy shall end by writing a marker outside `/work`, in the program's temp folder, after every file of the copy: a later step or another agent of the run that finds the marker finds `/work` as it was left, and a copy that stopped before the marker runs again whole. When the marker is gone, for example because the agent cleaned its temp folder, the next step copies the snapshot over `/work` again, replacing the files it names and bringing back files the agent deleted. Only text files reach `/work`, because the deploy reads the workspace's text files from git. Nothing in `/work` is copied back.

Rationale: a cloud run should start with the files a local run's working folder holds. Every user who can run the agent in a deployment can read what is copied, so the deploy docs say not to keep secrets in a working folder, and the error a run's user sees names no file.

## Examples

- Given an agent whose working folder holds `notes.md` and `.env`, when its step starts, then `/work/notes.md` is written after the instruction files and `/work/.env` is not.
- Given a working folder of 2,001 files, or a file that doesn't match the manifest, when its step starts, then the run fails with `harness-start-failed`, no file is written, and the error names no file.
- Given a copy that finished, when a later step starts, then nothing is read from the snapshot or copied again.
- Given a copy that stopped partway, when a later step starts, then the whole folder is copied again.
- Given an empty working folder, when its step starts, then only the marker is written.
