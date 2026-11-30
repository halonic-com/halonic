import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HeaderBadges } from "../badges/header-badges.tsx";
import { FeatureDialogs } from "../dialogs/feature-dialogs.tsx";
import type { StudioHost } from "../engine/engine-words.ts";
import { StudioHostContext } from "../engine/studio-host-context.ts";
import { usePresentationFromWidth } from "../frame/frame-effects.ts";
import { ShellFrame } from "../frame/shell-frame.tsx";
import { StatusBarItems } from "../frame/status-bar.tsx";
import { StatusBarSaveNote } from "../frame/status-bar-save-note.tsx";
import { Strips } from "../frame/strips.tsx";
import { ItemCardTakers } from "../item-page/item-card-takers.ts";
import { useDesktopOnlyPalette, usePaletteOpening } from "../palette/palette-opening.ts";
import { runWithToast, ShellPalette } from "../palette/shell-palette.tsx";
import { usePanelWindow } from "../panels/panel-window.ts";
import { BottomNavigation } from "../phone/bottom-navigation.tsx";
import type { MorePageSwitcher } from "../phone/more-page.tsx";
import { usePhoneBackButton } from "../phone/phone-back.ts";
import { PhoneTopBarSlot } from "../phone/phone-top-bar-actions.tsx";
import { usePhonePlaces } from "../phone/use-phone-places.ts";
import type { ItemRef } from "../points/item-kinds.ts";
import type { KeyboardPlatform } from "../points/keybindings.ts";
import type { ResourceWatch } from "../resources/resource-watch.ts";
import { announceSaveNotes } from "../save/save-note-words.ts";
import { useAvailableSections } from "../settings/available-sections.ts";
import { SettingsDialog } from "../settings/settings-dialog.tsx";
import { useSettingsOpening } from "../settings/settings-opening.ts";
import type { Shell } from "../shell.ts";
import { useHelpMenu } from "../sidebar/help-menu.ts";
import { studioTab } from "../sidebar/sidebar-views.tsx";
import { SignInPrompt } from "../sign-in-needed/sign-in-prompt.tsx";
import { usePageHeadingFocus, usePageHeadingFocusAfterDialog } from "../tabs/history-moves.ts";
import { TabPages } from "../tabs/tab-pages.tsx";
import { currentLocation } from "../tabs/tab-set.ts";
import { useWindowKeys } from "../tabs/use-window-keys.ts";
import { WindowTabStrip } from "../tabs/window-tab-strip.tsx";
import { HistoryButtons } from "../title-bar/history-buttons.tsx";
import { TitleBarBrand } from "../title-bar/title-bar-brand.tsx";
import { TitleBarItems } from "../title-bar/title-bar-items.tsx";
import type { WelcomeStart } from "../welcome/start-status.ts";
import type { WorkspaceContext } from "../workspace-context.ts";
import { shownPageOf } from "./active-item.ts";
import { useClosingGoneItemTabs } from "./gone-item-tabs.ts";
import { useOpenPageAcrossLayouts } from "./layout-crossing.ts";
import { placeStackMoves } from "./place-stack-moves.ts";
import { itemLocationOf, showItemInWindow } from "./show-item.ts";
import { useShownPlaces } from "./shown-places.ts";
import { useShownReaders } from "./shown-title.ts";
import { StudioPage } from "./studio-page.tsx";
import { StudioPhonePage, StudioPhoneTopBar } from "./studio-phone.tsx";
import { StudioStatusBar } from "./studio-status-bar.tsx";
import type { StudioWorkspace } from "./studio-workspace.ts";
import { TitleBarStart, useSidebarWidth } from "./title-bar-start.tsx";
import { useWindowColumn } from "./window-column.tsx";
import { type ChosenFormat, WindowFormatLocale } from "./window-format.tsx";
import { useWindowOpeners } from "./window-openers.ts";
import { windowPanelParts } from "./window-panel.tsx";
import { useOpenSettings } from "./window-settings.ts";
import { appName, useActiveTabPage, useActiveTabTitle, useWindowTitle } from "./window-title.ts";
import { type StudioSwitcher, withActions } from "./with-actions.ts";

// The switcher's types live with `withActions`, which reads them; the window still offers them.
export type { StudioSwitcher, WindowActions } from "./with-actions.ts";

/** Props for {@link StudioWindow}. */
export interface StudioWindowProps {
  /** The registered features and the window's announcer, close stack, engine and toasts. */
  readonly shell: Shell;
  /** The open workspace: its tabs, Recent, save state and services. */
  readonly workspace: StudioWorkspace;
  /** Where the Studio runs; only the desktop app binds the window keys (Ctrl T, Ctrl W, …). */
  readonly host: StudioHost;
  /** Decides Ctrl or ⌘ in the key hints and the keys. */
  readonly platform: KeyboardPlatform;
  /** The language of the Studio's words, such as `en`, set on `<html lang>`. */
  readonly language: string;
  /**
   * The system's region format as a language tag, such as `nl-NL`, read by the desktop app.
   * Formats' "Follow this computer" uses it; without it Formats follows the browser's language.
   */
  readonly regionFormat?: string | undefined;
  /** The format chosen in Settings → Formats, which the window's times follow over the region's. */
  readonly chosenFormat?: ChosenFormat | undefined;
  /**
   * The sidebar's workspace switcher, once the app has a workspace menu (T3). The menu is a list of
   * rows, or a function of the window's actions for rows that open a page (**Workspace settings…**).
   */
  readonly switcher?: StudioSwitcher | undefined;
  /** The phone's More page switcher row, once the app has a workspace picker (T3). */
  readonly phoneSwitcher?: MorePageSwitcher | undefined;
  /** The workspace's header badges, such as "Not trusted yet · Review", on the desktop. */
  readonly badges?: ReactNode;
  /**
   * What the workspace opens over the window on the desktop and on a phone, such as the trust
   * check, which a refused start opens where no header badge shows.
   */
  readonly dialogs?: ReactNode;
  /** The header badge on the phone's More page, on its own line under the workspace row. */
  readonly phoneBadge?: ReactNode;
  /**
   * The engine's resource report, for the status bar item with Halonic's memory and free disk
   * space. The desktop app passes it; a served browser and a phone don't show the item.
   */
  readonly resources?: ResourceWatch | undefined;
  /** Halonic's start, for the status bar's "Getting runs ready…"; only the desktop app passes it. */
  readonly start?: WelcomeStart | undefined;
  /**
   * This place has no host settings yet, so Settings and Ctrl K leave out the `host` sections
   * (Assistant, Agent sandbox, About Halonic): a served browser until `halonic serve` gives the
   * page the computer's settings (HAL-6159 design, section 5).
   */
  readonly withoutHostSettings?: boolean | undefined;
}

/**
 * The whole Studio window, put together from the shell's parts. On the desktop
 * (`shell.studio-window`): the Halonic Studio mark, Back and Forward in the title bar, with the
 * features' items at its right end (`shell.title-bar-items`), the icon rail and the list column
 * beside it (`shell.rail-frame`), the window tabs above the content pane (`shell.frame`), the
 * active tab's page with the last five kept mounted, the
 * status bar items with the save note at its right end, and the Ctrl K palette, opened from the Search box, Mod K, **+** and Ctrl T.
 * Settings opens over it (`shell.settings-window`) from the context's `openSettings`, the
 * rail's Settings button and, in the desktop app, Mod ,.
 *
 * On a phone (`shell.studio-phone`): the top bar with Back and **Search**, the page of the phone
 * place the user is in, and the bottom navigation, with Android's back handled by the shell. The
 * phone keeps its own places (`usePhonePlaces`) next to the desktop's tabs, and a window that
 * crosses `PHONE_MAX_WIDTH` keeps the page that's open (`useOpenPageAcrossLayouts`).
 *
 * @example
 * <StudioWindow shell={shell} workspace={workspace} host="desktop-app" platform="windows" language="en" />
 */
export function StudioWindow(props: StudioWindowProps) {
  // What the window draws deep down, such as a page that can't load its code, reads the host here,
  // and its times follow the system's region format, as Formats' "Follow this computer" does.
  return (
    <StudioHostContext value={props.host}>
      <WindowFormatLocale regionFormat={props.regionFormat} chosenFormat={props.chosenFormat}>
        <StudioWindowBody {...props} />
      </WindowFormatLocale>
    </StudioHostContext>
  );
}

function StudioWindowBody(props: StudioWindowProps) {
  const { shell, workspace, host, platform, withoutHostSettings } = props;
  const { tabs } = workspace;
  const { announcer, contributions } = shell;
  const palette = usePaletteOpening(platform);
  const settings = useSettingsOpening(host, platform);
  const showSettingsDialog = settings.show;
  // The sections this window has, so the list, the dialog and Ctrl K all leave out the same ones.
  const placeSections = useMemo(() => {
    const all = contributions.settings.list();
    return withoutHostSettings === true ? all.filter(({ scope }) => scope !== "host") : all;
  }, [contributions, withoutHostSettings]);
  const baseContextFor = useCallback(
    (featureId: string) => shell.services.contextFor(featureId, workspace.services),
    [shell, workspace.services],
  );
  const sections = useAvailableSections(placeSections, baseContextFor);
  const settingsSections = useMemo(
    () => sections.map(({ id, title }) => ({ id, title })),
    [sections],
  );
  const desktop = usePresentationFromWidth() === "desktop";
  const phone = usePhonePlaces();
  // The phone top bar's slot for the page's own buttons; `null` on the desktop, which has none.
  const [topBarSlot, setTopBarSlot] = useState<HTMLElement | null>(null);
  const { open: openPhone, backFrom: backFromPhone } = phone;
  const panelWindow = usePanelWindow();
  // Settings is a dialog on the desktop and a page on the More stack below 600px (flow-settings 13).
  // Read when it opens, so the context stays the same as the window narrows or widens.
  const onDesktop = useRef(desktop);
  onDesktop.current = desktop;
  const settingsScroll = useRef(0);
  const openSettings = useOpenSettings({
    onDesktop,
    showDialog: showSettingsDialog,
    openPhone,
    scroll: settingsScroll,
    sections,
    workspaceName: workspace.name,
    host,
  });
  const focusNewPage = usePageHeadingFocus();
  // A page opened from a dialog that closes as it opens it, such as Ctrl K's palette or a Settings
  // section: the dialog's focus return mustn't win over the `h1`.
  const focusPageOpenedFromDialog = usePageHeadingFocusAfterDialog();
  // Settings closes as one of its sections opens a page. Its focus return to the rail's Settings
  // must come before the page's `h1` takes it, at every width (C383 SP1).
  const focusOpenedPage = () =>
    settings.opening === undefined ? focusNewPage() : focusPageOpenedFromDialog();
  const { openPlaceHere, openHere, openItemInNewTab } = useWindowOpeners({
    desktop,
    tabs,
    phone,
    announcer,
    focusOpenedPage,
  });
  const readers = useShownReaders(tabs, phone.topBar.title);
  // The pages that take items as cards, which `showItem` asks first.
  const cardTakers = useMemo(() => new ItemCardTakers(), []);
  // The phone's page, read when a feature asks what shows, so the context stays the same.
  const phonePage = useRef(phone.page);
  phonePage.current = phone.page;
  const shownPage = useCallback(
    () =>
      shownPageOf(
        onDesktop.current ? currentLocation(tabs.active).key : phonePage.current.location.key,
      ),
    [tabs],
  );
  // The sidebar switch's tab, kept here in memory only so a view can ask for another one.
  const [sidebarView, setSidebarView] = useState<string>(studioTab);
  const sidebarWidth = useSidebarWidth();
  const showSidebarView = useCallback(
    (viewId: string) => {
      const known =
        viewId === studioTab ||
        contributions.sidebarViews.list().some((view) => view.id === viewId);
      if (known) setSidebarView(viewId);
    },
    [contributions],
  );
  const contextFor = useCallback(
    (featureId: string): WorkspaceContext => ({
      ...shell.services.contextFor(featureId, workspace.services),
      ...(onDesktop.current ? { ...readers.desktop, showSidebarView, showItem } : readers.phone),
      host,
      shown: shownPage,
      openPlace: (place) => openPlaceHere.current(place),
      ...placeStackMoves(onDesktop, openPhone, backFromPhone),
      badges: shell.badges,
      saving: workspace.saving,
      closeStack: shell.closeStack,
      panelWindow: panelWindow.control,
      openItem: (item, options) => openHere.current(itemLocationOf(item, windowItems, options)),
      openItemInNewTab: (item) => openItemInNewTab.current(itemLocationOf(item, windowItems)),
      openSettings,
      settingsSections,
      // Called later, once `runCommand` below is defined; it runs the command with this context.
      runCommand: (commandId) => runCommand(commandId),
    }),
    [
      shell,
      workspace,
      host,
      openSettings,
      openPhone,
      backFromPhone,
      settingsSections,
      contributions,
      readers,
      showSidebarView,
      shownPage,
      panelWindow.control,
    ],
  );
  // Read later, once `contextFor` is defined: a kind names its items with its feature's context.
  const windowItems = { kinds: contributions.itemKinds, contextFor };
  function showItem(item: ItemRef) {
    return showItemInWindow(item, tabs, cardTakers, windowItems);
  }
  const runCommand = (commandId: string): boolean => {
    const command = contributions.commands.get(commandId, contextFor);
    if (command === undefined) {
      return false;
    }
    runWithToast(command, contextFor, shell.toasts);
    return true;
  };
  const sidebarSwitcher = withActions(props.switcher, { runCommand });
  // The same list each render, so the sidebar subscribes to the places' signals only once.
  const places = useMemo(() => contributions.places.list(), [contributions]);
  const kinds = useMemo(() => contributions.itemKinds.list(), [contributions]);
  const signIns = useMemo(() => contributions.signIns.list(), [contributions]);
  useClosingGoneItemTabs(tabs, kinds, contextFor, phone.retitle);
  usePhoneBackButton(!desktop, shell.closeStack, phone);
  const placeOfKind = (kind: string) => contributions.itemKinds.get(kind)?.place;
  useOpenPageAcrossLayouts({ desktop, tabs, phone, placeOfKind, showSettings: showSettingsDialog });
  // Read on every phone move and signal change, so the bottom bar's counts follow (HAL-13371).
  const shown = useShownPlaces(places, contextFor);
  useWindowKeys({ host, platform, tabs, toasts: shell.toasts, onNewTab: palette.show });
  useDesktopOnlyPalette(palette, desktop);
  useEffect(() => announceSaveNotes(workspace.saving, announcer), [workspace, announcer]);
  // The Places button is the frame's; Settings opened from the drawer gives focus back to it.
  const placesButton = useRef<HTMLButtonElement>(null);
  // A phone shows its own place's page, not the active tab's, so the title names that page.
  const tabTitle = useActiveTabTitle(tabs);
  // Picking a place or a file in the narrow window's Places drawer opens another page and closes it.
  const activeTabPage = useActiveTabPage(tabs);
  useWindowTitle(desktop ? tabTitle : phone.topBar.title, workspace.name);
  // The features' badges first, as the status bar shows them; a window as narrow as a phone
  // shows the same ones on More, as it has no status bar (WCAG 1.4.10).
  const headerBadges = (
    <>
      <HeaderBadges registry={shell.badges} />
      {props.badges}
    </>
  );
  const help = useHelpMenu(contributions.help, contextFor);
  const column = useWindowColumn({
    contributions,
    workspace,
    placeOfKind,
    phonePage: desktop ? undefined : phone.page.location,
    places,
    announcer,
    platform,
    contextFor,
    onSearch: palette.show,
    onSettings: () => openSettings(),
    help,
    switcher: sidebarSwitcher,
    view: { selected: sidebarView, select: setSidebarView },
    width: sidebarWidth.sidebar,
  });
  const panel = windowPanelParts({
    panels: contributions.panelWindows.list(),
    state: panelWindow,
    platform,
    closeStack: shell.closeStack,
    contextFor,
  });

  return (
    <ShellFrame
      announcer={announcer}
      placesButton={placesButton}
      shownPage={activeTabPage}
      closeStack={shell.closeStack}
      engine={shell.engine}
      engineStarting={workspace.engineStarting}
      toasts={shell.toasts}
      language={props.language}
      titleBar={
        <>
          <TitleBarStart>
            <TitleBarBrand />
            <HistoryButtons tabs={tabs} navigation={workspace.navigation} />
          </TitleBarStart>
          <span className="flex-1" />
          {panel.button}
          <TitleBarItems items={contributions.titleBar.list()} contextFor={contextFor} />
        </>
      }
      tabs={<WindowTabStrip tabs={tabs} onNewTab={palette.show} windowKeys={{ host, platform }} />}
      badges={headerBadges}
      saveNote={<StatusBarSaveNote saving={workspace.saving} />}
      phoneBadges={<HeaderBadges registry={shell.badges} layout="strip" />}
      dialogs={props.dialogs}
      panel={panel.slot}
      strips={
        <>
          <SignInPrompt
            window="studio"
            appTitle={appName}
            signIns={signIns}
            contextFor={contextFor}
            workspace={workspace}
          />
          <Strips strips={contributions.strips.list()} contextFor={contextFor} />
        </>
      }
      rail={column.rail}
      sidebar={column.sidebar}
      statusBar={
        <StudioStatusBar
          {...props}
          items={<StatusBarItems items={contributions.statusBar.list()} contextFor={contextFor} />}
          engineStarting={workspace.engineStarting}
        />
      }
      phoneTopBar={
        <StudioPhoneTopBar
          places={phone}
          slot={setTopBarSlot}
          panelButton={panel.phoneButton}
          items={<StatusBarItems items={contributions.titleBar.list()} contextFor={contextFor} />}
          search={{
            recent: workspace.recent,
            providers: contributions.search.providers(),
            commands: contributions.commands
              .list(contextFor)
              .filter((command) => command.phone !== false),
            kinds: contributions.itemKinds,
            contextFor,
            announcer,
            toasts: shell.toasts,
            notAnswering: shell.engine.words.notAnswering,
            platform,
          }}
        />
      }
      phoneNavigation={
        phone.navigation === undefined ? undefined : (
          <BottomNavigation places={shown} rail={column.entries} {...phone.navigation} />
        )
      }
    >
      {desktop ? (
        <TabPages
          tabs={tabs}
          cardTakers={cardTakers}
          renderPage={(location, tab) => (
            <StudioPage
              location={location}
              shell={shell}
              tabs={tabs}
              tabId={tab.id}
              announcer={announcer}
              contextFor={contextFor}
              backLink
              sidebarViewShown={sidebarView !== studioTab}
              {...column.page}
            />
          )}
        />
      ) : (
        <PhoneTopBarSlot value={topBarSlot}>
          <StudioPhonePage
            places={phone}
            shown={shown}
            rail={column.page.rail}
            switcher={props.phoneSwitcher}
            menuSwitcher={sidebarSwitcher}
            badge={props.phoneBadge}
            desktopBadges={headerBadges}
            onSettings={() => openSettings()}
            help={help}
            settingsPlace={host === "desktop-app" ? "app" : "served"}
            settingsSections={sections}
            regionFormat={props.regionFormat}
            settingsScroll={settingsScroll}
            workspaceName={workspace.name}
            shell={shell}
            tabs={tabs}
            announcer={announcer}
            contextFor={contextFor}
          />
        </PhoneTopBarSlot>
      )}
      {/* A phone searches in its Search sheet; Ctrl K's palette is the desktop's. */}
      {palette.open && desktop ? (
        <ShellPalette
          tabs={tabs}
          recent={workspace.recent}
          providers={contributions.search.providers()}
          commands={contributions.commands.list(contextFor)}
          kinds={contributions.itemKinds}
          contextFor={contextFor}
          announcer={announcer}
          toasts={shell.toasts}
          notAnswering={shell.engine.words.notAnswering}
          platform={platform}
          onClose={palette.close}
          onOpenedHere={focusPageOpenedFromDialog}
        />
      ) : null}
      {settings.opening === undefined ? null : (
        <SettingsDialog
          key={settings.opening}
          sections={sections}
          workspaceName={workspace.name}
          place={host === "desktop-app" ? "app" : "served"}
          regionFormat={props.regionFormat}
          requested={settings.requested}
          lastShown={settings.lastShown}
          onShown={settings.remember}
          rowKey={host === "desktop-app" ? platform : undefined}
          contextFor={contextFor}
          announcer={announcer}
          onClose={settings.close}
          returnFocus={() => placesButton.current}
        />
      )}
      <FeatureDialogs hosts={contributions.dialogs.list()} contextFor={contextFor} />
    </ShellFrame>
  );
}
