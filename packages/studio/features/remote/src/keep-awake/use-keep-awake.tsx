import { useMemo, useSyncExternalStore } from "react";
import { type KeepAwakeParts, keepAwakeModel } from "./keep-awake.ts";

/** The keep-awake switch as Settings › Remote shows it: its value, and a change that saves it. */
export interface KeepAwakeSwitch {
  readonly keep: boolean;
  /** Tells the shell and saves; the value changes only when both worked. */
  readonly change: (keep: boolean, remoteOn: boolean) => Promise<void>;
}

const noSubscribe = () => () => undefined;

/**
 * The keep-awake switch over `parts`, or `undefined` without them (served Studio, the phone), so
 * the row doesn't show. It draws again when another window or the CLI changes the setting.
 */
export function useKeepAwake(parts: KeepAwakeParts | undefined): KeepAwakeSwitch | undefined {
  const settings = parts?.settings;
  const host = parts?.host;
  // The section builds `parts` anew on each render; the model follows its two services.
  const model = useMemo(
    () =>
      settings === undefined || host === undefined ? undefined : keepAwakeModel({ settings, host }),
    [settings, host],
  );
  const keep = useSyncExternalStore(model?.subscribe ?? noSubscribe, () => model?.keep() ?? false);
  if (model === undefined) return undefined;
  return { keep, change: model.change };
}
