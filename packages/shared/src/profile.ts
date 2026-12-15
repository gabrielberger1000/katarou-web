import { z } from "zod";
import { LANGUAGES } from "./languages.js";
import { profileTextViolation } from "./profile-text.js";

/** CEFR levels, ordered. Index in this array is the comparison key. */
export const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

export const cefrRank = (l: CefrLevel): number => CEFR_LEVELS.indexOf(l);
export const cefrAtLeast = (level: CefrLevel | null, min: CefrLevel): boolean =>
  level !== null && cefrRank(level) >= cefrRank(min);

const KNOWN_LANG_CODES = new Set(LANGUAGES.map((l) => l.code));

/**
 * Handle rules are a one-way door: they are baked into URLs, the snapshot,
 * and (in M1) key registry lookups. Lowercase alnum + underscore, 3–20 chars.
 * The DB check constraint in 0001_profiles.sql must stay in sync with this.
 */
export const HANDLE_REGEX = /^[a-z0-9_]{3,20}$/;

/**
 * Validation messages are stable CODES, not prose, so the UI can localize them
 * (packages/shared stays framework-free and locale-agnostic). Every reachable
 * constraint sets one of these; the web app maps code -> localized string, and
 * falls back to a generic message for any zod built-in that leaks through an
 * unreachable path (e.g. a bad CEFR enum, which the dropdown can't produce).
 * Keep this list in sync with the `validation.*` keys in apps/web/src/i18n.
 */
export const PROFILE_VALIDATION_CODES = [
  "handle_format",
  "display_name_required",
  "display_name_too_long",
  "bio_too_long",
  "country_format",
  "city_format",
  "languages_distinct",
  "timezone_invalid",
  "language_unknown",
  "native_required",
  "native_too_many",
  "learning_required",
  "learning_too_many",
  // contact details in bio or display_name (profile-text.ts)
  "text_has_link",
  "text_has_phone",
  "text_has_contact",
] as const;
export type ProfileValidationCode = (typeof PROFILE_VALIDATION_CODES)[number];

/**
 * Public profile text may not carry contact details. Sync: the
 * profiles_bio_screened / profiles_display_name_screened CHECKs (0012), which
 * run the same patterns.
 */
const screenProfileText = (text: string, ctx: z.RefinementCtx) => {
  const code = profileTextViolation(text);
  if (code) ctx.addIssue({ code: z.ZodIssueCode.custom, message: code });
};

export const LearningLangSchema = z.object({
  code: z.string().refine((c) => KNOWN_LANG_CODES.has(c), "language_unknown"),
  level: z.enum(CEFR_LEVELS).nullable(),
});
export type LearningLang = z.infer<typeof LearningLangSchema>;

export const BIO_MAX = 1000;
export const CITY_MAX = 80;
export const AVATARS = ["orange", "film", "map", "book", "music", "plant", "town", "cup"] as const;
export type Avatar = (typeof AVATARS)[number];

export const VISIBILITY = ["public", "members", "hidden"] as const;
export type Visibility = (typeof VISIBILITY)[number];

/**
 * What a user may write about themselves. Sync: these fields plus `id` are the
 * only profile columns the owner may insert or update (column grants in
 * 0009 and 0035). A new field here needs adding to both grants,
 * or saves fail with 42501.
 */
export const ProfileInputSchema = z.object({
  handle: z.string().regex(HANDLE_REGEX, "handle_format"),
  display_name: z
    .string()
    .min(1, "display_name_required")
    .max(50, "display_name_too_long")
    .superRefine(screenProfileText),
  avatar: z.enum(AVATARS).nullable().default(null),
  city: z.string().trim().min(1, "city_format").max(CITY_MAX, "city_format")
    .regex(/\p{L}/u, "city_format").regex(/^[^\p{Cc}@:/]+$/u, "city_format")
    .superRefine(screenProfileText).nullable().default(null),
  bio: z.string().max(BIO_MAX, "bio_too_long").superRefine(screenProfileText).nullable(),
  country: z
    .string()
    .length(2, "country_format")
    .regex(/^[A-Z]{2}$/, "country_format")
    .nullable(),
  /** IANA identifier, e.g. "Asia/Tokyo". UI validates against Intl.supportedValuesOf. */
  timezone: z.string().min(1, "timezone_invalid").max(64, "timezone_invalid").nullable(),
  native_langs: z
    .array(z.string().refine((c) => KNOWN_LANG_CODES.has(c), "language_unknown"))
    .min(1, "native_required")
    .max(4, "native_too_many"),
  learning_langs: z
    .array(LearningLangSchema)
    .min(1, "learning_required")
    .max(6, "learning_too_many"),
  visibility: z.enum(VISIBILITY),
}).refine(p => new Set([...p.native_langs, ...p.learning_langs.map(l => l.code)]).size ===
  p.native_langs.length + p.learning_langs.length, "languages_distinct");
export type ProfileInput = z.infer<typeof ProfileInputSchema>;

/** Full row as stored (id + timestamps added by the DB). */
export interface ProfileRow extends ProfileInput {
  id: string;
  created_at: string;
  updated_at: string;
}
