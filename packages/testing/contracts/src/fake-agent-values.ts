import type { MessagingRefusal } from "@halonicjs/ports";

/** A call's refusal, as a channel call, a send or an answer gives it. */
export function refused(
  reason: MessagingRefusal,
): Promise<{ outcome: "refused"; reason: MessagingRefusal }> {
  return Promise.resolve({ outcome: "refused", reason });
}

/** A deep copy of plain data, so a test can't change the fake's items through what a read gave. */
export function copy<Value>(value: Value): Value {
  return JSON.parse(JSON.stringify(value)) as Value;
}
