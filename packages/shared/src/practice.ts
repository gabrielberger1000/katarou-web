import { z } from "zod";

// Sync with valid_practice in 0030. Weekly local wall time, Sunday = 0.
// End is exclusive. Use 1440 for midnight at the end of the selected day.
export const FORMATS = ["voice", "video", "text", "inPerson"] as const;
export const FREQUENCIES = ["any", "occasional", "weekly", "twice", "often"] as const;
export const DURATIONS = [0, 15, 30, 45, 60, 90] as const;
const minute = z.number().int().multipleOf(15).min(0).max(1440);
export const PracticeSchema = z.object({
  slots: z.array(z.tuple([z.number().int().min(0).max(6), minute, minute])
    .refine(([, start, end]) => start < end)).max(21),
  formats: z.array(z.enum(FORMATS)).max(4),
  frequency: z.enum(FREQUENCIES),
  duration: z.number().refine(n => DURATIONS.some(d => d === n)),
}).strict();
export type Practice = z.infer<typeof PracticeSchema>;
export const DEFAULT_PRACTICE: Practice = { slots: [], formats: [], duration: 0, frequency: "any" };
export const INTERESTS = ["food", "film", "travel", "reading", "music", "nature", "design", "daily"] as const;
export type Interest = (typeof INTERESTS)[number];

export interface PartnerSettings {
  interests: Interest[];
  welcomes_beginners: boolean;
  practice: Practice;
  looking: boolean;
  email_locale: "en" | "ja" | null;
}

export const SavedPartnerSchema = z.object({
  p_partner: z.string().uuid(),
  p_saved: z.boolean(),
}).strict();
export const SavedPartnerIds = z.array(z.string().uuid());
