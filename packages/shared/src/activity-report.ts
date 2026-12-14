import { z } from "zod";

// The admin RPC returns counts only. A null day predates tracking, while
// missing keys within a recorded day are genuine zeroes.
export const ACTIVITY_METRICS = [
  "sent", "accepted", "declined", "expired", "withdrawn", "proposed", "countered",
  "agreed", "purchases", "purchased", "spent", "reversed",
] as const;
export type ActivityMetric = typeof ACTIVITY_METRICS[number];

const count = z.number().int().nonnegative().safe();
const language = z.string().regex(/^[a-z]{2}$/);
const coverage = z.object({ active: count, mutual: count, scheduled: count, overlap: count });
const pair = coverage.extend({ native: language, learning: language }).strict();
const day = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  counts: z.record(z.enum(ACTIVITY_METRICS), count).nullable(),
}).strict();

export const ExchangeReportSchema = z.object({
  window: z.union([z.literal(7), z.literal(30)]),
  asOf: z.string().datetime({ offset: true }),
  startedAt: z.string().datetime({ offset: true }),
  directory: coverage.extend({ pairs: z.array(pair) }).strict(),
  conversations: count,
  priorConversations: count,
  paid: z.boolean(),
  days: z.array(day),
}).strict().refine(r => r.days.length === 2 * r.window);

export type ExchangeReport = z.infer<typeof ExchangeReportSchema>;
