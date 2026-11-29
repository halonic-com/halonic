import type { TauriIpc } from "./tauri-ipc.ts";

/**
 * How long a call waits for the shell's answer before the page notes it.
 * The shell keeps the same limit (`LIMIT_MS` in `halonic-command-waits`)
 * and refuses a shorter time.
 */
export const commandWaitLimitMs = 5000;

/** The longest wait the shell takes in a note: 24 hours. */
const longestWaitMs = 24 * 60 * 60 * 1000;

/** The shell command that writes a note to `shell.log`. */
const noteCommand = "command_wait_note";

/**
 * What a command's name looks like. The shell checks the same and refuses
 * the rest; checking here only saves a call that would be refused.
 */
const commandName = /^[a-z0-9_:|-]{1,64}$/;

/**
 * The same IPC, which also tells the shell when a call has waited more than
 * {@link commandWaitLimitMs} for its answer, and then when it answered, so
 * `shell.log` names the command a stuck window waits on (HAL-20522). The
 * installed app has no console to read that from, and Tauri gives the shell
 * no place to see a command answer, so the page reports it.
 *
 * A note holds the command's name and a time, never the call's arguments.
 *
 * The stream commands (`engine_stream` and the like) are noted like any
 * other: each answers as soon as its stream has opened, so a long wait on
 * one is a stream that doesn't open, not one that stays open (HAL-21739).
 * The call's own answer or refusal reaches the caller unchanged.
 *
 * @param ipc - the shell's IPC, as Tauri puts it on the page
 */
export function notingWaits<T extends TauriIpc>(ipc: T): T {
  const invoke = (command: string, args?: Record<string, unknown>): Promise<unknown> => {
    const call = ipc.invoke(command, args);
    if (command === noteCommand || !commandName.test(command)) {
      return call;
    }
    const began = performance.now();
    let noted = false;
    const timer = setTimeout(() => {
      noted = true;
      note(ipc, { command });
    }, commandWaitLimitMs);
    const answered = () => {
      clearTimeout(timer);
      if (noted) {
        note(ipc, { command, answeredAfterMs: wholeWait(performance.now() - began) });
      }
    };
    // Its own branch, so the caller's promise stays the shell's.
    call.then(answered, answered);
    return call;
  };
  // One bound function for each function of Tauri's, so two reads of a
  // property give the same function, as they do on Tauri's own object.
  const boundFunctions = new WeakMap<object, unknown>();
  // Everything else is read from Tauri's object and called on it. The
  // proxy stands on an empty object, since Tauri's own may be frozen, and a
  // proxy can't answer differently for a frozen property.
  return new Proxy({} as T, {
    get: (_empty, name) => {
      if (name === "invoke") {
        return invoke;
      }
      const value: unknown = Reflect.get(ipc, name);
      if (typeof value !== "function") {
        return value;
      }
      if (!boundFunctions.has(value)) {
        boundFunctions.set(value, value.bind(ipc));
      }
      return boundFunctions.get(value);
    },
    has: (_empty, name) => Reflect.has(ipc, name),
  });
}

/** The wait as the shell takes it: whole milliseconds, from the limit to a day. */
function wholeWait(waitedMs: number): number {
  return Math.min(Math.max(Math.round(waitedMs), commandWaitLimitMs), longestWaitMs);
}

/** Sends one note. A refusal goes to the console: the call it tells of goes on. */
function note(ipc: TauriIpc, args: { command: string; answeredAfterMs?: number }): void {
  ipc.invoke(noteCommand, args).catch((error: unknown) => {
    console.warn(`The shell didn't note the wait on ${args.command}:`, error);
  });
}
