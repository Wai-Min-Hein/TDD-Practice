export interface PollActor {
  roomName: string;
  connectionId: string;
  participantName: string;
}

export interface PollOption {
  id: string;
  label: string;
}

export interface RoomPoll {
  id: string;
  roomName: string;
  creatorConnectionId: string;
  createdBy: string;
  question: string;
  options: PollOption[];
  votesByConnection: Map<string, string>;
  createdAt: number;
  expiresAt: number;
  closedAt: number | null;
}

export interface RoomPollResult {
  id: string;
  question: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  closedAt: string | null;
  status: "open" | "closed";
  totalVotes: number;
  winningOptionId: string | null;
  options: Array<PollOption & { votes: number; percentage: number }>;
}
