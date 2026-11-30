// A Vitest setup file (see vitest.config.ts): in every test of this package,
// each command result and each event payload must be plain data, so the
// kernel can't grow a command or event a client in another process couldn't
// receive (HAL-21561). A value that isn't fails the test that produced it.
import { CommandBus } from "./command-bus.ts";
import { EventBus } from "./event-bus.ts";
import { plainDataProblem } from "./plain-data.ts";

/** Throws when `value` can't cross the app boundary, naming where it came from. */
function requirePlain(value: unknown, source: string): void {
  const problem = plainDataProblem(value);
  if (problem !== undefined) {
    throw new TypeError(`${source} is not plain data: ${problem}`);
  }
}

const execute = CommandBus.prototype.execute;
CommandBus.prototype.execute = async function checkedExecute(
  this: CommandBus<never>,
  name: never,
  ...input: never[]
): Promise<unknown> {
  const result: unknown = await execute.call(this, name, ...input);
  requirePlain(result, `The result of the command "${String(name)}"`);
  return result;
} as typeof execute;

const emit = EventBus.prototype.emit;
EventBus.prototype.emit = function checkedEmit(
  this: EventBus<never>,
  name: never,
  payload: never,
): void {
  requirePlain(payload, `The payload of the event "${String(name)}"`);
  emit.call(this, name, payload);
} as typeof emit;
