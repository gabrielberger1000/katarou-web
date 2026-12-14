import { z } from "zod";
import { DURATIONS, FORMATS } from "./practice.js";

// Sync with valid_exchange in 0032. No free-form fields before consent.
// The first language is offered by the recipient, the second by the sender.
export const EXCHANGE_FREQUENCIES = ["once", "weekly", "twice", "often", "occasional"] as const;
export const QUARTER_MS = 15 * 60_000;
export const ExchangeSchema = z.object({
  startsAt: z.number().int().min(0).max(253402300799999).multipleOf(QUARTER_MS),
  first: z.string().regex(/^[a-z]{2}$/),
  second: z.string().regex(/^[a-z]{2}$/),
  minutes: z.number().refine(n => n > 0 && DURATIONS.some(d => d === n)),
  firstMinutes: z.number().int().min(5).multipleOf(5),
  format: z.enum(FORMATS),
  frequency: z.enum(EXCHANGE_FREQUENCIES),
}).strict().refine(p => p.first !== p.second && p.firstMinutes <= p.minutes - 5);

export type Exchange = z.infer<typeof ExchangeSchema>;
