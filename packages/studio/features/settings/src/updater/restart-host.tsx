import { type PreferenceStore, preferenceStoreKey } from "@halonicjs/app";
import {
  Dialog,
  type ToastStore,
  useOpenExternal,
  useToastStore,
  useWriteClipboard,
} from "@halonicjs/studio-kit";
import type { UpdaterHost } from "@halonicjs/studio-services";
import { copyDetails, copyDetailsWords, type DialogHostProps } from "@halonicjs/studio-shell";
import { useEffect, useRef, useState } from "react";
import { RestartRunsService, UpdaterService } from "../api.ts";
import { TRY_AGAIN, UPDATER_DIDNT_ANSWER } from "./about-text.ts";
import { type RestartFlow, RestartFlowService } from "./restart-flow.ts";
import type { RestartRuns } from "./restart-runs.ts";
import * as text from "./restart-text.ts";
import type { JustUpdated, UpdateStatus } from "./updater-status.ts";
import { useUpdateStatus } from "./use-update-status.ts";
import { WhatsNewDialog } from "./whats-new-dialog.tsx";
import { whatsNewDue } from "./whats-new-seen.ts";

/**
 * Draws the restart flow's dialog and says what the status bar can't (`settings.restart-host`):
 * the "Updated to" dialog (`settings.whats-new`) and the "didn't install" toast, once per start,
 * and the download's start and end for screen readers. It only reads the updater; a press on a button acts.
 */
export function RestartHost({ context }: DialogHostProps) {
  const host = context.services.find(UpdaterService);
  const flow = context.services.find(RestartFlowService);
  if (host === undefined || flow === undefined) return null;
  return (
    <RestartHostView
      host={host}
      flow={flow}
      runs={context.services.find(RestartRunsService)}
      preferences={context.services.find(preferenceStoreKey)}
      announce={(line, politeness) => context.announcer.announce(line, politeness)}
    />
  );
}

interface RestartHostViewProps {
  readonly host: UpdaterHost;
  readonly flow: RestartFlow;
  readonly runs: { count(): Promise<RestartRuns> } | undefined;
  readonly preferences: PreferenceStore | undefined;
  readonly announce: (line: string, politeness?: "polite" | "assertive") => void;
}

/** The toasts and dialogs already shown for each page's updater, so a window that remounts doesn't repeat them. */
const toastsShown = new WeakMap<UpdaterHost, Set<string>>();

/** The versions already announced as out under Scoop, so a window that remounts doesn't say it again. */
const toldManaged = new WeakMap<UpdaterHost, Set<string>>();

function RestartHostView({ host, flow, runs, preferences, announce }: RestartHostViewProps) {
  const toasts = useToastStore();
  const openExternal = useOpenExternal();
  const writeClipboard = useWriteClipboard();
  const status = useUpdateStatus(host);
  const [asking, setAsking] = useState<{ runs: RestartRuns; version: string } | null>(null);
  const [whatsNew, setWhatsNew] = useState<JustUpdated | null>(null);
  const [busy, setBusy] = useState(false);
  const before = useRef<UpdateStatus["state"]["kind"] | null>(null);
  const asked = useRef(false);
  const statusNow = useRef(status);
  statusNow.current = status;

  const restart = async () => {
    try {
      await host.restart();
    } catch {
      setBusy(false);
      toasts?.show({
        tone: "danger",
        title: UPDATER_DIDNT_ANSWER,
        action: { label: TRY_AGAIN, onClick: () => void restart() },
      });
    }
  };

  /** Counts the runs, then restarts or asks; Try again repeats all of it, so the question isn't skipped. */
  const request = async () => {
    const version = readyVersion(statusNow.current);
    if (version === null || asked.current) return;
    asked.current = true;
    try {
      const counted = (await runs?.count()) ?? { running: 0, waitingForYou: 0 };
      if (counted.running === 0) await restart();
      else setAsking({ runs: counted, version });
    } catch {
      toasts?.show({
        tone: "danger",
        title: UPDATER_DIDNT_ANSWER,
        action: { label: TRY_AGAIN, onClick: () => void request() },
      });
    } finally {
      asked.current = false;
    }
  };

  useEffect(() => flow.onRequest(request), [flow, runs]);

  useEffect(() => {
    if (status === null) return;
    flow.report(status);
    const { state } = status;
    announceDownload(before.current, state, announce);
    before.current = state.kind;
    announceManagedOnce(host, status, announce);
    const updated = whatsNewOf(host, status, preferences);
    if (updated !== null) setWhatsNew(updated);
    if (toasts !== null) showStartToasts(host, status, toasts, openExternal, writeClipboard);
    // Each status is handled once; the callbacks it reads are the page's own.
  }, [status]);

  if (asking === null) {
    return whatsNew === null ? null : (
      <WhatsNewDialog update={whatsNew} onClose={() => setWhatsNew(null)} />
    );
  }
  return (
    <Dialog
      title={text.DIALOG_TITLE}
      size="sm"
      busy={busy}
      confirm={{
        label: text.confirmLabel(asking.runs.running),
        variant: "danger",
        busyLabel: text.DIALOG_BUSY,
      }}
      footnote={text.installsOnQuit(asking.version)}
      onConfirm={() => {
        setBusy(true);
        void restart();
      }}
      onCancel={() => setAsking(null)}
    >
      {text.runsBody(asking.runs)}
    </Dialog>
  );
}

/** Says that a download started and that it is ready, once each, never the percentage. */
function announceDownload(
  before: UpdateStatus["state"]["kind"] | null,
  state: UpdateStatus["state"],
  announce: RestartHostViewProps["announce"],
): void {
  if (before === null || before === state.kind) return;
  if (state.kind === "downloading") announce(text.announceDownloading(state.version));
  if (state.kind === "ready" && before === "downloading") {
    announce(text.announceReady(state.version));
  }
}

/** Under Scoop, says once per version that it is out; the status bar item itself stays quiet. */
function announceManagedOnce(
  host: UpdaterHost,
  { managed, state }: UpdateStatus,
  announce: RestartHostViewProps["announce"],
): void {
  if (managed === null || state.kind !== "available") return;
  const told = toldManaged.get(host) ?? new Set<string>();
  toldManaged.set(host, told);
  if (told.has(state.version)) return;
  told.add(state.version);
  announce(text.announceManaged(state.version, managed.command), "polite");
}

function readyVersion(status: UpdateStatus | null): string | null {
  return status !== null && status.state.kind === "ready" && status.managed === null
    ? status.state.version
    : null;
}

/** The update to show the "Updated to" dialog for: once for this page, and once across reloads. */
function whatsNewOf(
  host: UpdaterHost,
  { justUpdated }: UpdateStatus,
  preferences: PreferenceStore | undefined,
): JustUpdated | null {
  if (justUpdated === null || !once(host, `updated:${justUpdated.to}`)) return null;
  return whatsNewDue(justUpdated.to, preferences ?? null) ? justUpdated : null;
}

/** True the first time `key` is asked for this page's updater, so a window that remounts doesn't repeat it. */
function once(host: UpdaterHost, key: string): boolean {
  const shown = toastsShown.get(host) ?? new Set<string>();
  toastsShown.set(host, shown);
  return !shown.has(key) && Boolean(shown.add(key));
}

/** The toasts a start can show, each once for this page: settings left behind, and an update that didn't install. */
function showStartToasts(
  host: UpdaterHost,
  status: UpdateStatus,
  toasts: ToastStore,
  openExternal: (address: string) => Promise<void>,
  writeClipboard: (text: string) => Promise<boolean>,
): void {
  const { justUpdated, state } = status;
  if (
    justUpdated !== null &&
    justUpdated.notCarriedOver.length > 0 &&
    once(host, `not-carried-over:${justUpdated.to}`)
  ) {
    toasts.show({
      tone: "info",
      title: text.settingsNotCarriedOver(justUpdated.from),
      text: text.SETTINGS_KEPT_COPY,
      sticky: true,
      action: {
        label: copyDetailsWords.label,
        onClick: () =>
          void copyDetails(text.notCarriedOverDetails(justUpdated), toasts, writeClipboard),
        keepOpen: true,
      },
    });
  }
  if (state.kind === "did-not-install" && once(host, `failed:${state.version}:${state.attempts}`)) {
    const again = {
      label: text.TRY_AGAIN,
      onClick: () =>
        void host
          .download()
          .catch(() => toasts.show({ tone: "danger", title: UPDATER_DIDNT_ANSWER })),
    };
    toasts.show({
      tone: "danger",
      title: text.didNotInstall(state.version, status.current),
      ...(state.attempts >= 2 ? { text: text.SECOND_FAILURE } : {}),
      sticky: true,
      action: again,
      secondAction: {
        label: text.OPEN_RELEASE_PAGE,
        onClick: () => void openExternal(state.notesUrl),
        keepOpen: true,
      },
    });
  }
}
