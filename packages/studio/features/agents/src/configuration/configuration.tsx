import {
  EmptyState,
  Select,
  SkeletonBar,
  type Tab,
  TabList,
  TabPanel,
  usePresentation,
  useTabIds,
} from "@halonicjs/studio-kit";
import type { ItemPageSectionListing, SectionsProps } from "@halonicjs/studio-shell";
import {
  type ComponentType,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type {
  AgentChange,
  AgentListing,
  AgentSettings,
  AgentStep,
  AgentsHost,
  AgentToolList,
} from "../api.ts";
import type { Load } from "../page/use-load.tsx";
import { PageMarks } from "../review/review-marks.tsx";
import { AgentStepsPage } from "./agent-steps-page.tsx";
import type { OpenAlias } from "./alias-line.tsx";
import { BehaviourPage } from "./behaviour-page.tsx";
import { type ConfigurationErrors, noConfigurationErrors } from "./configuration-errors.ts";
import { configurationWords as words } from "./configuration-words.ts";
import { HarnessPage } from "./harness-page.tsx";
import { ModelPage } from "./model-page.tsx";
import { SubagentsPage } from "./subagents-page.tsx";
import { ToolsPage } from "./tools-page.tsx";
import { useNarrowPanel } from "./use-narrow-panel.tsx";

/** Props for {@link Configuration}. */
export interface ConfigurationProps {
  /** The host, for the Harness page's check of the programs on this computer and the Tools page's pickers. */
  readonly host: AgentsHost;
  readonly name: string;
  readonly load: Load<AgentSettings>;
  /** The model aliases the agent's hub can use, for the Model page. */
  readonly aliases: Load<readonly string[]>;
  /** The model an agent without one uses; `undefined` when the workspace has no default. */
  readonly defaultModel: string | undefined;
  readonly retryAliases: () => void;
  readonly retry: () => void;
  /** Saves one change; resolves to whether it was written, and never rejects. */
  readonly save: (change: AgentChange) => Promise<boolean>;
  /** Hears how many fields of the open page aren't saved, for the toolbar's "1 field not saved". */
  readonly reportNotSaved?: ((count: number) => void) | undefined;
  /** Opens Behaviour with Instructions focused, for an agent that was just made. */
  readonly startOnInstructions?: boolean | undefined;
  /** Opens Library on a Tools list's tab, for **Open Library ›**; absent where the app can't. */
  readonly openLibrary?: ((list: AgentToolList) => void) | undefined;
  /** Opens an alias on Models, for the Model page's line under the picker; absent where the app can't. */
  readonly openAlias?: OpenAlias | undefined;
  /** Opens a subagent as a card on top of the panel; absent where there are no cards. */
  readonly openSubagent?: ((agent: AgentListing) => void) | undefined;
  /** Opens an agent step as a card on top of the panel; absent where there are no cards. */
  readonly openAgentStep?: ((step: AgentStep) => void) | undefined;
  /**
   * In a narrow panel, such as a subagent's card, the page list is a Select at the top instead of
   * a list at the side (flow-agents 5.1).
   */
  readonly narrow?: boolean | undefined;
  /** Reads text to screen readers, politely, for the Subagents page's changes. */
  readonly announce?: ((text: string) => void) | undefined;
  /** The sections other features add to the agent's page, such as Routines' Triggers; each is a page. */
  readonly sections?: readonly ItemPageSectionListing[] | undefined;
  /** Draws a section of {@link sections}; the shell's, absent where there's no window. */
  readonly Sections?: ComponentType<SectionsProps> | undefined;
  /**
   * Whether a request to open at the model (`agents.configuration.open-at-model`) is waiting: the
   * Model page is then shown with its picker focused, and `onModelShown` called.
   */
  readonly showModel?: boolean;
  /** Called once the Model page was shown for the waiting request, which then stops waiting. */
  readonly onModelShown?: () => void;
  /** Where it opens, for the agent map's add buttons; on Behaviour when absent. */
  readonly start?: ConfigurationStart | undefined;
  /**
   * The page shown, for an agent page that opens one itself, such as the Try it chat's
   * **Open harness**; without it Configuration keeps its own, starting on Behaviour.
   */
  readonly page?: ConfigurationPage | undefined;
  /** Hears the page the person picks in the list. */
  readonly onPickPage?: ((page: ConfigurationPage) => void) | undefined;
  /** The errors on each page, for the counters in the page list; none when absent. */
  readonly errors?: ConfigurationErrors | undefined;
}

type BuiltPageId = "behaviour" | "model" | "harness" | "tools" | "subagents" | "agentSteps";

/** Configuration's pages: one of the agents feature's own, or a section another feature adds, by its id. */
export type ConfigurationPage = BuiltPageId | `section:${string}`;
type PageId = ConfigurationPage;

/**
 * Where Configuration opens, for the agent map's add buttons: on a page, one of its own or a
 * section's by its id. For Subagents, `adding` opens its Add subagent dialog; elsewhere `focus`
 * moves the focus the button had to the page: Tools to its first heading once the lists are read,
 * a section's page to its tab, since the section has no heading of its own. A section's page
 * passes `step` to its section, such as `SECTION_ADD_STEP` for **Add trigger**'s Prompt.
 */
export interface ConfigurationStart {
  readonly page: PageId;
  readonly adding?: boolean | undefined;
  readonly focus?: boolean | undefined;
  readonly step?: string | undefined;
}

/**
 * The pages that are built, in the order of flow-agents 5.1. A page with errors carries their
 * number, read as "Model, 1 error" (`agents.configuration.error-counts`).
 */
function builtPages(errors: ConfigurationErrors): readonly Tab<PageId>[] {
  return (["behaviour", "model", "harness", "tools", "subagents", "agentSteps"] as const).map(
    (id) => {
      const count = id === "model" || id === "tools" ? errors[id] : 0;
      return {
        id,
        label: words.pageNames[id],
        ...(count > 0 && {
          count: { value: count, tone: "danger" as const, name: words.errors(count) },
        }),
      };
    },
  );
}

/** Where Configuration opens unless it's asked to open elsewhere. */
const onBehaviour: ConfigurationStart = { page: "behaviour" };

/** The list's pages: the built ones, then a page per section, when the sections can be drawn. */
function pageTabs(
  sections: readonly ItemPageSectionListing[],
  Sections: ComponentType<SectionsProps> | undefined,
  errors: ConfigurationErrors,
): readonly Tab<PageId>[] {
  if (Sections === undefined) return builtPages(errors);
  return [
    ...builtPages(errors),
    ...sections.map((section) => ({ id: `section:${section.id}` as const, label: section.title })),
  ];
}

/** The picked page, or Behaviour when it's a section's page that is gone because its feature went. */
function shownPage(pages: readonly Tab<PageId>[], picked: PageId): PageId {
  return pages.some((one) => one.id === picked) ? picked : "behaviour";
}

/**
 * The picked page: the one the agent page opened, when it opens one itself, else Configuration's
 * own, starting where it was asked to start. Picking a page keeps it and tells the agent page.
 */
function usePickedPage(
  start: PageId,
  opened: PageId | undefined,
  onPick: ((page: PageId) => void) | undefined,
): readonly [PageId, (page: PageId) => void] {
  const [own, setOwn] = useState<PageId>(start);
  const pick = (page: PageId) => {
    setOwn(page);
    onPick?.(page);
  };
  return [opened ?? own, pick];
}

/** The page of a section another feature adds; nothing for one of the agents feature's own pages. */
function SectionPage({
  page,
  Sections,
  step,
}: {
  readonly page: PageId;
  readonly Sections: ComponentType<SectionsProps> | undefined;
  /** The step the section's page was opened for, if any. */
  readonly step: string | undefined;
}) {
  if (Sections === undefined || !page.startsWith("section:")) return null;
  const only = page.slice("section:".length);
  return step === undefined ? <Sections only={only} /> : <Sections only={only} step={step} />;
}

/**
 * The agent's Configuration (`agents.configuration.pages`): a list of pages on the left and the
 * picked page beside it. A page that isn't built is absent, not empty (flow-agents 5.1). The
 * sections other features add, such as Triggers, follow the agents feature's own pages
 * (`agents.configuration.section-pages`). On a phone, and in a panel too narrow for the column,
 * the list goes across the top instead, so the page keeps the full width
 * (`agents.configuration.pages-phone`, `agents.configuration.pages-narrow`).
 */
export function Configuration({
  host,
  name,
  load,
  aliases,
  defaultModel,
  retryAliases,
  retry,
  startOnInstructions,
  save,
  openLibrary,
  openAlias,
  reportNotSaved,
  openSubagent,
  openAgentStep,
  narrow = false,
  announce,
  sections = [],
  Sections,
  showModel = false,
  onModelShown,
  start = onBehaviour,
  page: openedPage,
  onPickPage,
  errors = noConfigurationErrors,
}: ConfigurationProps) {
  const pages = pageTabs(sections, Sections, errors);
  const [picked, setPicked] = usePickedPage(start.page, openedPage, onPickPage);
  const page = shownPage(pages, picked);
  // The Add subagent dialog opens once per press: once Subagents has been shown, coming back to it
  // doesn't open the dialog again.
  const [startAdding, setStartAdding] = useState(start.adding === true);
  useEffect(() => {
    if (page === "subagents") setStartAdding(false);
  }, [page]);
  // The add button's page takes the focus once; picking another page drops the request.
  const [focusPage, setFocusPage] = useState(start.focus === true);
  // The step the add button asked its section for, such as Add trigger's Prompt: picking a page by
  // hand drops it, so coming back to the section shows it as it is.
  const [sectionStep, setSectionStep] = useState(start.step);
  // The picker takes the focus once for each request, so a later click on Model doesn't move it.
  const [focusModel, setFocusModel] = useState(false);
  const modelShown = useEffectEvent(() => onModelShown?.());
  // Before the page is drawn, so Behaviour doesn't flash first.
  useLayoutEffect(() => {
    if (!showModel) return;
    setPicked("model");
    setFocusModel(true);
    modelShown();
  }, [showModel]);
  const ids = useTabIds();
  const phone = usePresentation() === "phone";
  const panel = useNarrowPanel();
  // One rule for the layout: a card's Select, a phone and a narrow panel all stack the list on top.
  const across = narrow || phone || panel.narrow;
  // Instructions takes the focus once; going to another page and back leaves it alone.
  const [focusInstructions, setFocusInstructions] = useState(startOnInstructions === true);
  const pickPage = (id: PageId) => {
    setPicked(id);
    setFocusInstructions(false);
    setFocusPage(false);
    setSectionStep(undefined);
  };
  if (load.kind === "failed") {
    return (
      <EmptyState
        tone="error"
        title={words.loadFailedTitle(name)}
        description={load.reason}
        action={{ label: words.tryAgain, onClick: retry, busy: load.retrying }}
      />
    );
  }
  return (
    <div
      ref={panel.ref}
      className={across ? "flex min-h-0 flex-1 flex-col" : "flex min-h-0 flex-1"}
    >
      <PageList
        narrow={narrow}
        across={across}
        ids={ids}
        pages={pages}
        page={page}
        onPick={pickPage}
        focusSelected={focusPage}
        onFocused={() => setFocusPage(false)}
      />
      <PagePanel narrow={narrow} ids={ids} pages={pages} page={page}>
        {load.kind === "ready" ? (
          <div className="max-w-column">
            <PageMarks agent={load.value} page={page} />
            {page === "behaviour" && (
              <BehaviourPage
                settings={load.value}
                focusInstructions={focusInstructions}
                save={save}
                reportNotSaved={reportNotSaved}
              />
            )}
            {page === "model" &&
              (aliases.kind === "failed" ? (
                <EmptyState
                  tone="error"
                  title={words.modelsLoadFailedTitle}
                  description={aliases.reason}
                  action={{ label: words.tryAgain, onClick: retryAliases, busy: aliases.retrying }}
                />
              ) : (
                <ModelPage
                  host={host}
                  settings={load.value}
                  aliases={aliases.kind === "ready" ? aliases.value : []}
                  defaultModel={defaultModel}
                  save={save}
                  reportNotSaved={reportNotSaved}
                  focus={focusModel}
                  onFocused={() => setFocusModel(false)}
                  openAlias={openAlias}
                />
              ))}
            {page === "harness" && <HarnessPage host={host} settings={load.value} save={save} />}
            {page === "tools" && (
              <ToolsPage
                host={host}
                settings={load.value}
                save={save}
                openLibrary={openLibrary}
                focusHeading={focusPage}
                onFocused={() => setFocusPage(false)}
              />
            )}
            {page === "subagents" && (
              <SubagentsPage
                host={host}
                settings={load.value}
                openSubagent={openSubagent}
                announce={announce}
                startAdding={startAdding}
              />
            )}
            {page === "agentSteps" && (
              <AgentStepsPage host={host} settings={load.value} openAgentStep={openAgentStep} />
            )}
            <SectionPage page={page} Sections={Sections} step={sectionStep} />
          </div>
        ) : (
          <div role="status" className="flex flex-col gap-4">
            <span className="sr-only">{words.loading(name)}</span>
            <SkeletonBar kind="value" />
            <SkeletonBar kind="value" />
          </div>
        )}
      </PagePanel>
    </div>
  );
}

/**
 * The list of pages: a Select at the top of a subagent's card, tabs across the top on a phone or
 * in a panel too narrow for the column, and tabs at the side elsewhere.
 */
function PageList({
  narrow,
  across,
  ids,
  pages,
  page,
  onPick,
  focusSelected,
  onFocused,
}: {
  readonly narrow: boolean;
  readonly across: boolean;
  readonly ids: ReturnType<typeof useTabIds>;
  readonly pages: readonly Tab<PageId>[];
  readonly page: PageId;
  readonly onPick: (page: PageId) => void;
  /** On a section's page, moves the focus to its tab, then calls `onFocused`. */
  readonly focusSelected: boolean;
  readonly onFocused: () => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const focused = useEffectEvent(onFocused);
  useEffect(() => {
    if (!focusSelected || !page.startsWith("section:")) return;
    list.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
    focused();
  }, [focusSelected, page]);
  if (narrow) {
    return (
      <div className="px-4 pt-4">
        <Select
          aria-label={words.pages}
          options={pages.map((each) => ({ value: each.id, label: each.label }))}
          value={page}
          onChange={(next) => onPick(next as PageId)}
        />
      </div>
    );
  }
  return (
    <div
      ref={list}
      className={
        across
          ? "border-b border-border px-4 py-3"
          : "w-52 shrink-0 border-e border-border px-2 py-4"
      }
    >
      <TabList
        label={words.pages}
        orientation={across ? "horizontal" : "vertical"}
        tabs={pages}
        selected={page}
        onSelect={onPick}
        ids={ids}
      />
    </div>
  );
}

/**
 * The picked page: a tab panel beside the page list, or, in a narrow panel where the list is a
 * Select, a plain region under it, since a Select has no tabs to name it.
 */
function PagePanel({
  narrow,
  ids,
  pages,
  page,
  children,
}: {
  readonly narrow: boolean;
  readonly ids: ReturnType<typeof useTabIds>;
  readonly pages: readonly Tab<PageId>[];
  readonly page: PageId;
  readonly children: ReactNode;
}) {
  if (narrow) {
    const label = pages.find((each) => each.id === page)?.label;
    return (
      <section aria-label={label} className="min-w-0 flex-1 overflow-auto p-4">
        {children}
      </section>
    );
  }
  return (
    <TabPanel ids={ids} tabs={pages} selected={page} className="min-w-0 flex-1 overflow-auto p-6">
      {children}
    </TabPanel>
  );
}
