import { verifies } from "@halonicjs/testing-spec";
import { expect, test } from "vitest";
import {
  type AgentSignInFields,
  agentSeat,
  agentSeatMatch,
  type SeatSignIn,
  type UserSeat,
} from "./agent-seat.ts";

// Made-up seats, folders, connection ids and user ids only.
const seats: SeatSignIn[] = [
  { id: "seat-a", configDir: "/srv/seats/a", connectionId: "conn-a" },
  { id: "seat-b", configDir: "/srv/seats/b/", connectionId: "conn-b" },
];
const userSeats: UserSeat[] = [
  { userId: "acme-user-1", seatId: "seat-b" },
  { userId: "acme-user-2", seatId: "seat-gone" },
];

function agent(fields: Partial<AgentSignInFields>): AgentSignInFields {
  return {
    configDir: undefined,
    connectionId: undefined,
    followsUserDefault: false,
    responsibleUserId: undefined,
    ...fields,
  };
}

verifies("paperclip.seats-history", () => {
  test("an agent is on the seat whose connection its settings name", () => {
    expect(agentSeat(agent({ connectionId: "conn-b" }), seats)).toBe("seat-b");
  });

  test("a folder of its own decides before its connection", () => {
    expect(agentSeat(agent({ configDir: "/srv/seats/b", connectionId: "conn-a" }), seats)).toBe(
      "seat-b",
    );
    expect(agentSeat(agent({ configDir: "/srv/seats/a/", connectionId: "conn-b" }), seats)).toBe(
      "seat-a",
    );
  });

  test("an agent with another sign-in is on no seat", () => {
    expect(agentSeat(agent({ connectionId: "conn-other" }), seats)).toBeUndefined();
    expect(agentSeat(agent({}), seats)).toBeUndefined();
    expect(
      agentSeat(agent({ configDir: "/srv/agents/agent-1/.claude", connectionId: "conn-a" }), seats),
    ).toBeUndefined();
  });

  test("a seat without a connection id takes no agent by connection", () => {
    const noConnection = [{ id: "seat-c", configDir: "/srv/seats/c", connectionId: undefined }];
    expect(agentSeat(agent({}), noConnection)).toBeUndefined();
  });
});

verifies("paperclip.seats-user-default", () => {
  test("an agent with no connection of its own is on its responsible user's default seat", () => {
    const follower = agent({ followsUserDefault: true, responsibleUserId: "acme-user-1" });
    expect(agentSeatMatch(follower, seats, userSeats)).toEqual({
      seatId: "seat-b",
      via: "user-default",
    });
  });

  test("an agent with its own connection stays on that connection's seat", () => {
    const own = agent({
      connectionId: "conn-a",
      followsUserDefault: true,
      responsibleUserId: "acme-user-1",
    });
    expect(agentSeatMatch(own, seats, userSeats)).toEqual({ seatId: "seat-a", via: "connection" });
  });

  test("an agent on no seat always says why", () => {
    const cases: [Partial<AgentSignInFields>, string][] = [
      [{ configDir: "/srv/agents/agent-1/.claude" }, "other-folder"],
      [{ connectionId: "conn-other" }, "other-connection"],
      [{ followsUserDefault: true }, "no-responsible-user"],
      [{ followsUserDefault: true, responsibleUserId: "acme-user-3" }, "user-default-not-set"],
      // A user whose seat is no longer in the settings counts as not set.
      [{ followsUserDefault: true, responsibleUserId: "acme-user-2" }, "user-default-not-set"],
      [{}, "no-sign-in"],
    ];
    for (const [fields, reason] of cases) {
      expect(agentSeatMatch(agent(fields), seats, userSeats)).toEqual({
        seatId: undefined,
        reason,
      });
    }
  });

  // HAL-19308: Chief moves to the paperclip_runner adapter. With
  // HALONIC_RUNNER_CLAUDE_AGENT_ENV on, the runner gives Claude the same
  // folder as claude_local; with it off there is no folder, so the agent
  // reaches its seat through its connection or its user's default.
  test("a paperclip_runner agent with the runner's agent environment on maps by its folder", () => {
    const runnerOn = agent({
      configDir: "/srv/seats/a",
      followsUserDefault: true,
      responsibleUserId: "acme-user-1",
    });
    expect(agentSeatMatch(runnerOn, seats, userSeats)).toEqual({ seatId: "seat-a", via: "folder" });
  });

  test("a paperclip_runner agent with the runner's agent environment off maps without a folder", () => {
    expect(agentSeatMatch(agent({ connectionId: "conn-b" }), seats, userSeats)).toEqual({
      seatId: "seat-b",
      via: "connection",
    });
    const runnerOff = agent({ followsUserDefault: true, responsibleUserId: "acme-user-1" });
    expect(agentSeatMatch(runnerOff, seats, userSeats)).toEqual({
      seatId: "seat-b",
      via: "user-default",
    });
    expect(agentSeatMatch(agent({ followsUserDefault: true }), seats, userSeats)).toEqual({
      seatId: undefined,
      reason: "no-responsible-user",
    });
  });
});
