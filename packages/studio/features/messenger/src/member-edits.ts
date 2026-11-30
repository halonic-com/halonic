import type { ChannelResult, MessagingAgent, MessagingId } from "@halonicjs/ports";
import { memberName } from "./channel.ts";
import {
  type ChannelAdmin,
  type Membership,
  membersOf,
  withAgent,
  withLead,
  withoutAgent,
} from "./channel-admin.ts";
import { channelAdminWords, failureReason } from "./channel-admin-words.ts";
import type { ConversationRow } from "./messenger.ts";

const words = channelAdminWords.members;

/** A change that waits for the person to confirm it in a dialog. */
export type Pending =
  | { readonly kind: "add"; readonly agent: MessagingAgent }
  | { readonly kind: "remove-lead"; readonly lead: string };

/**
 * Where focus goes once a change shows in the panel: a member's row, a member's **Remove from
 * channel**, or **Add an agent**. Plain data; the screen finds the element.
 */
export type MemberFocus =
  | { readonly kind: "member"; readonly member: MessagingId }
  | { readonly kind: "remove"; readonly member: MessagingId }
  | { readonly kind: "add" };

/** What {@link MemberEdits} holds: plain data, for a screen or another renderer to draw. */
export interface MemberEditsState {
  readonly pending: Pending | undefined;
  readonly failure: string | undefined;
  readonly busy: boolean;
  /** A change the source took, waiting for the panel to show it before focus moves. */
  readonly landed: { readonly membership: Membership; readonly focus: MemberFocus } | undefined;
}

/** What a change says once the source took it, and where focus goes then. */
interface After {
  readonly line: string;
  readonly focus: MemberFocus;
}

/** What {@link MemberEdits} tells its screen after a change the source took. */
export interface MemberEditsTold {
  /** What the status region says, such as "You added Iris to Engineering." */
  announce(line: string): void;
  /** The channel changed: the page reads it again. */
  changed(): void;
}

/**
 * A channel's member changes for the Members panel and a channel's box. The members are set at
 * once for Make lead, removing a member who isn't the lead and adding to a channel with no
 * messages; otherwise only once the person confirms the pending change (the history notice, or a
 * new lead). Each change takes away the button that had focus, so `landed` names where focus goes
 * once the panel shows the change (WCAG 2.4.3): after a remove the next row's **Remove from
 * channel**, else **Add an agent**; after Make lead or an add that agent's row (HAL-18835).
 */
export class MemberEdits {
  private state: MemberEditsState = {
    pending: undefined,
    failure: undefined,
    busy: false,
    landed: undefined,
  };
  private readonly listeners = new Set<() => void>();
  private readonly channels: Pick<ChannelAdmin, "setMembers" | "hasHistory">;
  private readonly told: MemberEditsTold;

  constructor(channels: Pick<ChannelAdmin, "setMembers" | "hasHistory">, told: MemberEditsTold) {
    this.channels = channels;
    this.told = told;
  }

  /** The changes now; the same object until they change. */
  readonly snapshot = (): MemberEditsState => this.state;

  /** Calls `listener` on every change. Returns a function that stops the calls. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Makes `member` the channel's lead. */
  makeLead(row: ConversationRow, member: MessagingId): void {
    void this.apply(row, withLead(row, member), {
      line: words.madeLead(memberName(row, member)),
      focus: { kind: "member", member },
    });
  }

  /** Adds `agent`; to a channel with messages only once the person confirms the history notice. */
  add(row: ConversationRow, agent: MessagingAgent): void {
    // A channel with no messages has nothing to show the new member, so it adds at once.
    this.channels.hasHistory(row.conversation.id).then(
      (history) =>
        history
          ? this.set({ pending: { kind: "add", agent } })
          : void this.apply(row, withAgent(row, agent.id), added(row, agent)),
      (error: unknown) => {
        failed(error);
        this.set({ failure: words.failed(failureReason(undefined, row.source?.label)) });
      },
    );
  }

  /** Removes `member`; the lead only once the person picks a new lead. */
  remove(row: ConversationRow, member: MessagingId): void {
    if (member !== row.conversation.agent) {
      void this.apply(row, withoutAgent(row, member), removed(row, member));
      return;
    }
    this.set({ pending: { kind: "remove-lead", lead: memberName(row, member) } });
  }

  /** Makes the pending change, as `membership`. */
  confirm(row: ConversationRow, membership: Membership): void {
    const { pending } = this.state;
    if (pending === undefined) return;
    const after =
      pending.kind === "add" ? added(row, pending.agent) : removed(row, row.conversation.agent);
    void this.apply(row, membership, after).then((done) => {
      if (done) this.set({ pending: undefined });
    });
  }

  /** Drops the pending change and its failure. */
  cancel(): void {
    this.set({ pending: undefined, failure: undefined });
  }

  /** The panel shows the landed change and focus moved. */
  focused(): void {
    this.set({ landed: undefined });
  }

  private async apply(row: ConversationRow, membership: Membership, after: After) {
    this.set({ busy: true, failure: undefined });
    const result: ChannelResult | undefined = await this.channels
      .setMembers(row.conversation.id, membership)
      .catch(failed);
    this.set({ busy: false });
    // The page reads the channel again at once, whether or not the source reports its own write.
    if (result?.outcome === "done") {
      this.told.announce(after.line);
      this.set({ landed: { membership, focus: after.focus } });
      this.told.changed();
      return true;
    }
    // None once the source is gone: the failure then says so instead of naming it.
    this.set({ failure: words.failed(failureReason(result, row.source?.label)) });
    return false;
  }

  private set(change: Partial<MemberEditsState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of [...this.listeners]) listener();
  }
}

/** Whether the row the page read again already shows `membership`. */
export function shows(row: ConversationRow, membership: Membership): boolean {
  const members = membersOf(row);
  return (
    row.conversation.agent === membership.lead &&
    members.length === membership.members.length &&
    membership.members.every((member) => members.includes(member))
  );
}

function removed(row: ConversationRow, member: MessagingId): After {
  const next = membersOf(row)[membersOf(row).indexOf(member) + 1];
  return {
    line: words.removed(memberName(row, member), row.conversation.title),
    focus: next === undefined ? { kind: "add" } : { kind: "remove", member: next },
  };
}

function added(row: ConversationRow, agent: MessagingAgent): After {
  return {
    line: words.added(agent.name, row.conversation.title),
    focus: { kind: "member", member: agent.id },
  };
}

function failed(error: unknown): undefined {
  console.error("Changing the channel's members failed:", error);
  return undefined;
}
