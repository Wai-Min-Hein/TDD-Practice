import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryRoomPollRepository } from "../../src/adapters/in-memory-room-poll.repository";
import { RoomPollService } from "../../src/services/room-poll.service";

const alice = { roomName: "general", connectionId: "alice-connection", participantName: "Alice" };
const bob = { roomName: "general", connectionId: "bob-connection", participantName: "Bob" };
const command = {
  question: "When should we meet?",
  options: ["Monday", "Tuesday"],
  durationMinutes: 5,
};
const start = Date.parse("2026-01-01T09:00:00.000Z");

describe("room polls", () => {
  let currentTime: number;
  let polls: RoomPollService;

  beforeEach(() => {
    currentTime = start;
    polls = new RoomPollService(new InMemoryRoomPollRepository(), () => currentTime);
  });

  it("opens a new poll with zero votes", () => {
    const poll = polls.create(alice, command);

    expect(poll).toMatchObject({
      createdBy: "Alice",
      question: command.question,
      status: "open",
      totalVotes: 0,
      winningOptionId: null,
      options: [
        { id: expect.any(String), label: "Monday", votes: 0, percentage: 0 },
        { id: expect.any(String), label: "Tuesday", votes: 0, percentage: 0 },
      ],
    });
  });

  it("keeps a five-minute poll open for the full five minutes", () => {
    const poll = polls.create(alice, command);
    currentTime += 4 * 60_000;

    expect(polls.get(alice.roomName, poll.id)).toMatchObject({
      status: "open",
      expiresAt: "2026-01-01T09:05:00.000Z",
    });
  });

  it("lists the most recently created poll first", () => {
    const first = polls.create(alice, command);
    currentTime += 1_000;
    const second = polls.create(alice, { ...command, question: "Where should we meet?" });

    expect(polls.list(alice.roomName).map((poll) => poll.id)).toEqual([second.id, first.id]);
  });

  it("rejects a second vote from the same connection", () => {
    const poll = polls.create(alice, command);
    const [monday, tuesday] = poll.options;
    polls.vote(bob, { pollId: poll.id, optionId: monday!.id });

    expect(() => polls.vote(bob, { pollId: poll.id, optionId: tuesday!.id }))
      .toThrow("ALREADY_VOTED");
    expect(polls.get(alice.roomName, poll.id).options.map((option) => option.votes))
      .toEqual([1, 0]);
  });

  it("reports vote shares and the winner for a closed poll", () => {
    const poll = polls.create(alice, command);
    const monday = poll.options[0]!;
    const afterVote = polls.vote(bob, { pollId: poll.id, optionId: monday.id });

    expect(afterVote.winningOptionId).toBeNull();
    const closed = polls.close(alice, poll.id);

    expect(closed).toMatchObject({ status: "closed", totalVotes: 1, winningOptionId: monday.id });
    expect(closed.options.map((option) => option.percentage)).toEqual([100, 0]);
    expect(() => polls.vote(alice, { pollId: poll.id, optionId: monday.id }))
      .toThrow("POLL_CLOSED");
  });

  it("leaves the winner empty when the two leading options tie", () => {
    const poll = polls.create(alice, command);
    const [monday, tuesday] = poll.options;
    polls.vote(alice, { pollId: poll.id, optionId: monday!.id });
    polls.vote(bob, { pollId: poll.id, optionId: tuesday!.id });

    expect(polls.close(alice, poll.id).winningOptionId).toBeNull();
  });

  it("reports expiry as the closing time for a poll that was left open", () => {
    const poll = polls.create(alice, command);
    currentTime = Date.parse(poll.expiresAt) + 1;

    expect(polls.get(alice.roomName, poll.id)).toMatchObject({
      status: "closed",
      closedAt: poll.expiresAt,
      winningOptionId: null,
    });
  });
});
