# app.new-library-item-code-folder

- Status: active
- Since: unreleased
- Source: HAL-22572 (plan on HAL-22568, step 2; HAL-20673 `rail-flows` line 19); builds on `app.new-library-item`, `workspace.code-folder-items`

When `newLibraryFile` or `libraryItemPath` is given the layout `code-folder`, the app package shall give the item's path under the folder's `.halonic/`, at the place the item's kind has at a workspace project's root, and shall number the id against the items loaded from that `.halonic/`. Without a layout, or with `workspace-project`, the paths shall stay as at a project's root. `itemPathIn` shall put any item path under `.halonic/` in a code folder and leave it unchanged in a workspace project.

## Examples

- Given a code folder with no items, when a collection "Claims" is asked for in it, then the file is `.halonic/library/collections/claims.collection.yaml`, and loading the folder as a code folder then finds the collection `claims`.
- Given a code folder with `.halonic/library/collections/claims.collection.yaml`, when a collection "Claims" is asked for, then the file is `.halonic/library/collections/claims-2.collection.yaml`.
- Given a workspace project, when a skill is asked for in the hub `acme`, then the file is still `hubs/acme/library/skills/<id>/SKILL.md`.
