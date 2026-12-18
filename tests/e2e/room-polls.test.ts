import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Server } from "socket.io";
import { io, type Socket } from "socket.io-client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { RoomPollResult } from "../../src/models/room-poll";
import { registerMessagingSocket } from "../../src/socket/messaging.socket";
import type { PollReply } from "../../src/socket/room-poll.socket";

const pollInput = {
  question: "When should we meet?",
  options: ["Monday", "Tuesday"],
  durationMinutes: 30,
};

function pollData<T>(reply: PollReply<T>): T {
  if (!reply.ok) throw new Error(`Unexpected poll error: ${reply.error}`);
  return reply.data;
}

describe("Room poll Socket.IO events", () => {
  const clients: Socket[] = [];
  let server: Server;
  let serverUrl: string;

  beforeEach(async () => {
    const httpServer = createServer();
    server = new Server(httpServer, { transports: ["websocket"] });
    registerMessagingSocket(server, { save: async () => {} });
    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
    const { port } = httpServer.address() as AddressInfo;
    serverUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    for (const client of clients) client.disconnect();
    clients.length = 0;
    await server.close();
  });

  async function connect(): Promise<Socket> {
    const client = io(serverUrl, {
      transports: ["websocket"],
      autoConnect: false,
      reconnection: false,
    });
    clients.push(client);

    await new Promise<void>((resolve, reject) => {
      client.once("connect", resolve);
      client.once("connect_error", reject);
      client.connect();
    });
    return client;
  }

  async function join(participantName: string, roomName: string): Promise<Socket> {
    const client = await connect();
    await client.timeout(1_000).emitWithAck("join-room", { participantName, roomName });
    return client;
  }

  async function createPoll(client: Socket): Promise<RoomPollResult> {
    const reply: PollReply<RoomPollResult> = await client.timeout(1_000)
      .emitWithAck("create-room-poll", pollInput);
    return pollData(reply);
  }

  it("lets a room member find a poll, vote, and read the final result", async () => {
    const alice = await join("Alice", "general");
    const bob = await join("Bob", "general");
    const poll = await createPoll(alice);
    const pollId = poll.id;
    const optionId = poll.options[0]!.id;

    await expect(bob.timeout(1_000).emitWithAck("list-room-polls"))
      .resolves.toMatchObject({ ok: true, data: [{ id: pollId, createdBy: "Alice" }] });
    await expect(bob.timeout(1_000).emitWithAck("vote-in-room-poll", { pollId, optionId }))
      .resolves.toMatchObject({ ok: true, data: { totalVotes: 1 } });
    await expect(alice.timeout(1_000).emitWithAck("close-room-poll", { pollId }))
      .resolves.toMatchObject({ ok: true, data: { status: "closed" } });
    await expect(bob.timeout(1_000).emitWithAck("get-room-poll", { pollId }))
      .resolves.toMatchObject({ ok: true, data: { winningOptionId: optionId } });
  });

  it("keeps polls in their room and lets only the creating connection close them", async () => {
    const alice = await join("Alice", "general");
    const otherAlice = await join("Alice", "general");
    const bob = await join("Bob", "planning");
    const { id: pollId } = await createPoll(alice);

    await expect(bob.timeout(1_000).emitWithAck("list-room-polls"))
      .resolves.toEqual({ ok: true, data: [] });
    await expect(bob.timeout(1_000).emitWithAck("get-room-poll", { pollId }))
      .resolves.toEqual({ ok: false, error: "POLL_NOT_FOUND" });
    await expect(otherAlice.timeout(1_000).emitWithAck("close-room-poll", { pollId }))
      .resolves.toEqual({ ok: false, error: "POLL_CREATOR_ONLY" });
  });

  it("requires the connection to join a room before it can create a poll", async () => {
    const client = await connect();

    await expect(client.timeout(1_000).emitWithAck("create-room-poll", pollInput))
      .resolves.toEqual({ ok: false, error: "ROOM_REQUIRED" });
  });

  it("rejects options that differ only by capitalization and surrounding spaces", async () => {
    const alice = await join("Alice", "general");
    const reply = alice.timeout(1_000).emitWithAck("create-room-poll", {
      ...pollInput,
      options: [" Monday ", "monday"],
    });

    await expect(reply).resolves.toEqual({
      ok: false,
      error: "INVALID_POLL_COMMAND",
      fields: ["options"],
    });
  });
});
