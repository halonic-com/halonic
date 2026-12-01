// The window part of the public API of @halonicjs/studio-shell, re-exported by
// `index.ts` to keep that file under the size limit.
export {
  type AppWindowContent,
  type AppWindowId,
  appWindowFor,
  type OpenAppWindow,
} from "./window/app-windows.ts";
export {
  FocusedWindow,
  type FocusedWindowProps,
  focusedFrameClass,
  focusedPanelClass,
  focusedWindowTitle,
  focusedWindowWords,
  type MountedFocusedWindow,
  mountFocusedWindow,
} from "./window/focused-window.tsx";
export {
  type ItemPageSectionViewProps,
  SECTION_ADD_STEP,
  type SectionsProps,
} from "./window/item-page-sections.tsx";
export type { ItemPageSectionListing, ItemViewProps } from "./window/item-view.tsx";
export {
  type MountedStudioWindow,
  mountStudioWindow,
} from "./window/mount-studio-window.tsx";
export type { SentItems } from "./window/sent-items.ts";
export { shownPlaces } from "./window/shown-places.ts";
export {
  type PlaceListPageProps,
  type PlaceViewProps,
  StudioPage,
  type StudioPageProps,
} from "./window/studio-page.tsx";
export {
  StudioPhonePage,
  type StudioPhonePageProps,
  StudioPhoneTopBar,
  type StudioPhoneTopBarProps,
} from "./window/studio-phone.tsx";
export { StudioSidebar, type StudioSidebarProps } from "./window/studio-sidebar.tsx";
export {
  type StudioSwitcher,
  StudioWindow,
  type StudioWindowProps,
  type WindowActions,
} from "./window/studio-window.tsx";
export { StudioWorkspace, type StudioWorkspaceOptions } from "./window/studio-workspace.ts";
export type { ChosenFormat } from "./window/window-format.tsx";
