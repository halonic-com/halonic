# library.open-docs-folder

- Status: draft
- Since: unreleased
- Source: HAL-12227 (Iris's walk of the Acme sample, HAL-12225); plan approved on HAL-12255; folder from HAL-12261; toast from HAL-13066; Code's page in place of the Files sidebar view, HAL-22832 (decided on HAL-22831, option A)

While the window offers `openItem` on the desktop, the Library place shall give the empty Knowledge tab its "Open the docs folder" button (`library.library-page`). Pressing it shall open Code's page in the active tab and ask its file tree to reveal the workspace's `docs` folder (`files.code-page`, `files.tree.reveal-request`). When there is no `docs` folder, the tree shows the deepest folder above it; the button shall create and write nothing, and when the tree answers that it showed another row (`nearest`), the place shall show one `info` toast, read politely: "There's no docs folder in this workspace yet. Make one on your computer, then put documents in it." Focus shall stay where the tree puts it. On a phone, or where the window offers no `openItem`, the tab shall show its sentence without the button.

## Examples

- Given the desktop and an empty Knowledge tab,
  when "Open the docs folder" is pressed,
  then Code's page opens and its tree is asked to reveal `docs`.
- Given a phone and an empty Knowledge tab,
  then no "Open the docs folder" button shows.
- Given the desktop and a window that offers no `openItem`,
  then no "Open the docs folder" button shows.
- Given the desktop, an empty Knowledge tab and no `docs` folder in the workspace,
  when "Open the docs folder" is pressed,
  then Code's tree shows the workspace root and one `info` toast reads "There's no docs folder in this workspace yet. Make one on your computer, then put documents in it."
