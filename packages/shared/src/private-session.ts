import { z } from "zod";

// These events travel inside the encrypted, franked message body only.
// A reply repeats the exact terms so it cannot apply to a different time.
export const SESSION_LENGTHS = [20, 30, 45, 60] as const;
export const PrivateSessionSchema = z.object({
  id: z.string().uuid(),
  revision: z.number().int().positive().safe(),
  action: z.enum(["suggest", "accept", "decline", "withdraw", "cancel"]),
  startsAt: z.number().int().positive().max(Date.UTC(9999, 11, 30)).multipleOf(60_000),
  minutes: z.union([z.literal(20), z.literal(30), z.literal(45), z.literal(60)]),
}).strict();
export type SessionEvent = z.infer<typeof PrivateSessionSchema>;
