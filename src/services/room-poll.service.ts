import { randomUUID } from "node:crypto";
import type { PollActor, RoomPoll, RoomPollResult } from "../models/room-poll";
import type { RoomPollRepository } from "../ports/room-poll-repository";
import type { CreateRoomPoll, VoteInRoomPoll } from "../schema/room-poll.schema";

type PollErrorCode =
  | "POLL_NOT_FOUND"
  | "POLL_CLOSED"
  | "OPTION_NOT_FOUND"
  | "ALREADY_VOTED"
  | "POLL_CREATOR_ONLY";

export class RoomPollError extends Error {
  constructor(readonly code: PollErrorCode) {
    super(code);
  }
}

export class RoomPollService {
  constructor(
    private readonly repository: RoomPollRepository,
    private readonly now: () => number = Date.now,
  ) {}

  create(actor: PollActor, command: CreateRoomPoll): RoomPollResult {
    const createdAt = this.now();
    const poll: RoomPoll = {
      id: randomUUID(),
      roomName: actor.roomName,
      creatorConnectionId: actor.connectionId,
      createdBy: actor.participantName,
      question: command.question,
      options: command.options.map((label) => ({ id: randomUUID(), label })),
      votesByConnection: new Map(),
      createdAt,
      expiresAt: createdAt + command.durationMinutes * 1_000,
      closedAt: null,
    };

    this.repository.save(poll);
    return this.results(poll, createdAt);
  }

  list(roomName: string): RoomPollResult[] {
    const now = this.now();

    return this.repository.list(roomName)
      .sort((left, right) => left.createdAt - right.createdAt)
      .map((poll) => this.results(poll, now));
  }

  get(roomName: string, pollId: string): RoomPollResult {
    return this.results(this.findPoll(roomName, pollId), this.now());
  }

  vote(actor: PollActor, command: VoteInRoomPoll): RoomPollResult {
    const poll = this.findPoll(actor.roomName, command.pollId);
    const now = this.now();
    if (this.closingTime(poll, now) !== null) {
      throw new RoomPollError("POLL_CLOSED");
    }
    if (!poll.options.some((option) => option.id === command.optionId)) {
      throw new RoomPollError("OPTION_NOT_FOUND");
    }
    if (poll.votesByConnection.has(command.optionId)) {
      throw new RoomPollError("ALREADY_VOTED");
    }

    poll.votesByConnection.set(actor.connectionId, command.optionId);
    this.repository.save(poll);
    return this.results(poll, now);
  }

  close(actor: PollActor, pollId: string): RoomPollResult {
    const poll = this.findPoll(actor.roomName, pollId);
    if (poll.creatorConnectionId !== actor.connectionId) {
      throw new RoomPollError("POLL_CREATOR_ONLY");
    }

    const now = this.now();
    if (this.closingTime(poll, now) === null) {
      poll.closedAt = now;
      this.repository.save(poll);
    }
    return this.results(poll, now);
  }

  private findPoll(roomName: string, pollId: string): RoomPoll {
    const poll = this.repository.find(roomName, pollId);
    if (!poll) throw new RoomPollError("POLL_NOT_FOUND");
    return poll;
  }

  private closingTime(poll: RoomPoll, now: number): number | null {
    if (poll.closedAt !== null) return poll.closedAt;
    return now >= poll.expiresAt ? poll.expiresAt : null;
  }

  private results(poll: RoomPoll, now: number): RoomPollResult {
    const closedAt = this.closingTime(poll, now);
    const totalVotes = poll.votesByConnection.size;
    const votesPerOption = new Map<string, number>();

    for (const optionId of poll.votesByConnection.values()) {
      votesPerOption.set(optionId, (votesPerOption.get(optionId) ?? 0) + 1);
    }

    const options = poll.options.map((option) => {
      const votes = votesPerOption.get(option.id) ?? 0;
      const percentage = totalVotes === 0 ? 0 : Math.round(votes / totalVotes * 100);
      return { ...option, votes, percentage };
    });
    const rankedOptions = [...options].sort((left, right) => right.votes - left.votes);

    return {
      id: poll.id,
      question: poll.question,
      createdBy: poll.createdBy,
      createdAt: new Date(poll.createdAt).toISOString(),
      expiresAt: new Date(poll.expiresAt).toISOString(),
      closedAt: closedAt === null ? null : new Date(closedAt).toISOString(),
      status: closedAt === null ? "open" : "closed",
      totalVotes,
      winningOptionId: closedAt !== null && totalVotes > 0
        ? rankedOptions[0]?.id ?? null
        : null,
      options,
    };
  }
}
