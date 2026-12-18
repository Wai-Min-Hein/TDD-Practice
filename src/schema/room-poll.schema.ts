import { z } from "zod";

export const createRoomPollSchema = z.object({
  question: z.string().trim().min(1).max(160),
  options: z.array(z.string().trim().min(1).max(80)).min(2).max(6),
  durationMinutes: z.number().int().min(1).max(120),
}).refine(({ options }) => new Set(options).size === options.length, {
  path: ["options"],
  message: "Poll options must be distinct",
});

export const roomPollIdSchema = z.object({
  pollId: z.uuid(),
});

export const voteInRoomPollSchema = roomPollIdSchema.extend({
  optionId: z.uuid(),
});

export type CreateRoomPoll = z.infer<typeof createRoomPollSchema>;
export type VoteInRoomPoll = z.infer<typeof voteInRoomPollSchema>;
