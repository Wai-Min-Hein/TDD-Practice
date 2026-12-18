import type { RoomPoll } from "../models/room-poll";

export interface RoomPollRepository {
  save(poll: RoomPoll): void;
  find(roomName: string, pollId: string): RoomPoll | undefined;
  list(roomName: string): RoomPoll[];
}
