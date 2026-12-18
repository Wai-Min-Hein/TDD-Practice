import type { RoomPoll } from "../models/room-poll";
import type { RoomPollRepository } from "../ports/room-poll-repository";

export class InMemoryRoomPollRepository implements RoomPollRepository {
  private readonly rooms = new Map<string, Map<string, RoomPoll>>();

  save(poll: RoomPoll): void {
    let room = this.rooms.get(poll.roomName);
    if (!room) {
      room = new Map();
      this.rooms.set(poll.roomName, room);
    }

    room.set(poll.id, poll);
  }

  find(roomName: string, pollId: string): RoomPoll | undefined {
    return this.rooms.get(roomName)?.get(pollId);
  }

  list(roomName: string): RoomPoll[] {
    const room = this.rooms.get(roomName);
    return room ? [...room.values()] : [];
  }
}
