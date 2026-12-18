import type { Socket } from "socket.io";
import type { ZodType } from "zod";
import type { PollActor } from "../models/room-poll";
import {
  createRoomPollSchema,
  roomPollIdSchema,
  voteInRoomPollSchema,
} from "../schema/room-poll.schema";
import { RoomPollError, type RoomPollService } from "../services/room-poll.service";

export type PollReply<Result> =
  | { ok: true; data: Result }
  | { ok: false; error: string; fields?: string[] };

export function registerRoomPollSocket(socket: Socket, polls: RoomPollService): void {
  function respond<Result>(
    acknowledgement: unknown,
    operation: (actor: PollActor) => PollReply<Result>,
  ): void {
    if (typeof acknowledgement !== "function") return;

    const { roomName, participantName } = socket.data;
    if (
      typeof roomName !== "string" || !roomName || !socket.rooms.has(roomName) ||
      typeof participantName !== "string" || !participantName
    ) {
      acknowledgement({ ok: false, error: "ROOM_REQUIRED" });
      return;
    }

    let reply: PollReply<Result>;
    try {
      reply = operation({ roomName, participantName, connectionId: socket.id });
    } catch (error) {
      if (!(error instanceof RoomPollError)) {
        console.error("Room poll command failed", error);
      }
      reply = {
        ok: false,
        error: error instanceof RoomPollError ? error.code : "INTERNAL_ERROR",
      };
    }

    acknowledgement(reply);
  }

  function registerCommand<Command, Result>(
    event: string,
    schema: ZodType<Command>,
    execute: (actor: PollActor, command: Command) => Result,
  ): void {
    socket.on(event, (payload: unknown, acknowledgement: unknown) => {
      respond(acknowledgement, (actor) => {
        const parsed = schema.safeParse(payload);
        if (!parsed.success) {
          const fields = parsed.error.issues.map((issue) => issue.path.join(".") || "payload");
          return { ok: false, error: "INVALID_POLL_COMMAND", fields: [...new Set(fields)] };
        }
        return { ok: true, data: execute(actor, parsed.data) };
      });
    });
  }

  registerCommand("create-room-poll", createRoomPollSchema, (actor, command) =>
    polls.create(actor, command),
  );
  registerCommand("get-room-poll", roomPollIdSchema, (actor, { pollId }) =>
    polls.get(actor.roomName, pollId),
  );
  registerCommand("vote-in-room-poll", voteInRoomPollSchema, (actor, command) =>
    polls.vote(actor, command),
  );
  registerCommand("close-room-poll", roomPollIdSchema, (actor, { pollId }) =>
    polls.close(actor, pollId),
  );

  socket.on("list-room-polls", (acknowledgement: unknown) => {
    respond(acknowledgement, (actor) => ({ ok: true, data: polls.list(actor.roomName) }));
  });
}
