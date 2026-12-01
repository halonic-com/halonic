import { itemPathIn, type NewLibraryItemError, newLibraryFile } from "@halonicjs/app";
import { KindedError } from "@halonicjs/std";
import type {
  LibraryItemPlace,
  NewSkillDraft,
  NewSkillHost,
  NewSkillHub,
  SkillRef,
} from "@halonicjs/studio-feature-library/api";
import { type FolderLayout, filesOf, type LoadedWorkspace } from "@halonicjs/workspace";
import { loadFolderItems } from "../studio/folder-items.ts";
import { unsavedSource } from "./workspace-library-items.ts";
import type { WorkspaceSkillsParts } from "./workspace-skills.ts";

/**
 * The words of each reason core gives a skill for making no file; a sentence, as the dialog shows
 * it. A connector's reasons never come for a skill, so they fall back to {@link cantMake}.
 */
const refusals: Partial<Record<NewLibraryItemError, string>> = {
  name_missing: "Give it a name.",
  description_missing: "Say when an agent should use this skill.",
};
const cantMake = "Check the fields, then try again.";

/**
 * Makes skills for the New skill dialog (`studio.workspace-new-skill`). Core's `newLibraryFile`
 * makes the id, path and text; the file is written as one change that shows in Changes and can be
 * undone. The dialog asks for the hubs and the folder while it is open, so they are read from a
 * snapshot of the workspace that `prepare` and `create` load again.
 *
 * @example
 * services.provide(NewSkillHostService, new WorkspaceNewSkill({ files, onChange }));
 */
export class WorkspaceNewSkill implements NewSkillHost {
  readonly #parts: WorkspaceSkillsParts;
  #snapshot: LoadedWorkspace | undefined;

  /** Told the name of each item made, so its tab can show it before the Library reads it again. */
  readonly #made: ((place: LibraryItemPlace, name: string) => void) | undefined;

  constructor(parts: WorkspaceSkillsParts, made?: (place: LibraryItemPlace, name: string) => void) {
    this.#parts = parts;
    this.#made = made;
  }

  async prepare(): Promise<void> {
    await this.#load();
  }

  hubs(): readonly NewSkillHub[] {
    if (this.#snapshot === undefined) return [];
    return filesOf(this.#snapshot, "hub").map((hub) => ({
      id: hub.value.id,
      name: hub.value.name,
    }));
  }

  folder({ name, hub }: NewSkillDraft): string {
    // The description is a placeholder: only the path is wanted, and a made file needs one.
    const made =
      this.#snapshot === undefined
        ? undefined
        : newLibraryFile(
            this.#snapshot,
            { kind: "skill", name, description: "-", hub },
            this.#layout,
          );
    if (made?.ok) return made.value.path.replace(/SKILL\.md$/, "");
    return itemPathIn(this.#layout, `${hub === null ? "" : `hubs/${hub}/`}library/skills/`);
  }

  async create(draft: NewSkillDraft): Promise<SkillRef> {
    const made = newLibraryFile(await this.#load(), { kind: "skill", ...draft }, this.#layout);
    if (!made.ok) throw new KindedError("invalid_input", refusals[made.error] ?? cantMake);
    const { id, path, text } = made.value;
    this.#parts.files.change(`Added skill ${id}`, { [path]: text });
    this.#made?.({ hub: draft.hub, id }, draft.name.trim());
    return { hub: draft.hub, id };
  }

  get #layout(): FolderLayout {
    return this.#parts.layout ?? "workspace-project";
  }

  async #load(): Promise<LoadedWorkspace> {
    this.#snapshot = await loadFolderItems(this.#parts.files, this.#layout, unsavedSource);
    return this.#snapshot;
  }
}
