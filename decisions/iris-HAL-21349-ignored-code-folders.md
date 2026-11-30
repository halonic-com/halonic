# Decision: the folder facts leave out top-level folders git ignores

- Task: HAL-21349

## Covers

- `studio.folder-facts`

## What changes

- The sentence that said leaving out git-ignored folders "comes with HAL-21349" now states the
  rule: while the folder is a git repository, a top-level folder that git ignores, such as `dist/`,
  isn't a code folder inside. One example is added. No other requirement text changes.

## Why

HAL-20673 rail flows, section 0, already leaves these folders out; HAL-21331 left that part for
this task.
