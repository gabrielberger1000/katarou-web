import {
  cefrAtLeast, languageName,
  type CefrLevel, type Interest, type Practice, type SnapshotProfile,
} from "@exchange/shared";
import { MESSAGES, type Locale } from "../i18n";
import { countryName } from "../profile/location";

export type ViewerLangs = Pick<SnapshotProfile, "id" | "native_langs" | "learning_langs">;

export interface DirectoryFilters {
  /** I’m learning this language. */
  theySpeak?: string;
  /** I speak this language. */
  theyWant?: string;
  minLevel?: CefrLevel;
  country?: string;
  city?: string;
  text?: string;
  mutualOnly?: boolean;
  activity?: "week" | "month";
  format?: Practice["formats"][number];
  interest?: Interest;
  beginner?: boolean;
}

export interface RankedProfile {
  profile: SnapshotProfile;
  rotation: number;
  score: 0 | 1 | 2;
  theyTeach: string[];
  youTeach: string[];
  pair: { they: string; you: string } | null;
}

// A single saved pair can fill both selects. For multilingual profiles use
// all reciprocal combinations, without arbitrarily picking the first one.
export function initialLanguages(viewer: ViewerLangs | null): DirectoryFilters {
  if (!viewer?.native_langs.length || !viewer.learning_langs.length) return {};
  return viewer.native_langs.length === 1 && viewer.learning_langs.length === 1
    ? { theySpeak: viewer.learning_langs[0]!.code, theyWant: viewer.native_langs[0] }
    : { mutualOnly: true };
}

// Fold Latin accents for typing on other keyboards, keeping distinctions
// such as Japanese voiced kana and vowel marks in other scripts.
export function searchKey(value: string): string {
  return value.normalize("NFKD").toLowerCase().replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
    .normalize("NFC").trim().replace(/\s+/g, " ");
}

function matchesFilters(p: SnapshotProfile, f: DirectoryFilters, query: string, locale: Locale) {
  if (p.activity === "month" && f.activity !== "month") return false;
  if (f.activity === "week" && p.activity !== "day" && p.activity !== "week") return false;
  if (f.format && !p.practice?.formats.includes(f.format)) return false;
  if (f.interest && !p.interests?.includes(f.interest)) return false;
  if (f.beginner && !p.welcomes_beginners) return false;
  if (f.theySpeak && !p.native_langs.includes(f.theySpeak)) return false;
  if ((f.theyWant || f.minLevel) && !p.learning_langs.some(l =>
    (!f.theyWant || f.theyWant === l.code) && (!f.minLevel || cefrAtLeast(l.level, f.minLevel)))) return false;
  if (f.country && p.country !== f.country) return false;
  if (f.city && (!p.city || searchKey(p.city) !== searchKey(f.city))) return false;
  if (!query) return true;
  const fields = [
    p.display_name, "@" + p.handle, p.bio, p.city, p.country,
    p.country && countryName(p.country, locale),
    ...(p.interests ?? []).map(i => MESSAGES[locale][`interest.${i}`]),
    ...p.native_langs.map(code => languageName(code, locale)),
    ...p.learning_langs.map(l => languageName(l.code, locale)),
  ];
  return fields.some(value => value && searchKey(value).includes(query));
}

const freshness = { day: 4, week: 3, fortnight: 2, month: 1 };

// Stable within the day. Ties rotate instead of rewarding repeated edits.
function rotation(id: string, day: number) {
  let hash = day;
  for (const c of id) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  return hash >>> 0;
}

export type LanguagePair = Pick<DirectoryFilters, "theySpeak" | "theyWant">;

export function describePartner(
  profile: SnapshotProfile, learningCodes: Set<string>, nativeCodes: Set<string>,
  selected: LanguagePair, now: number,
): RankedProfile {
  const theyTeach = profile.native_langs.filter(c => learningCodes.has(c));
  const youTeach = profile.learning_langs.map(l => l.code).filter(c => nativeCodes.has(c));
  const score = theyTeach.length && youTeach.length ? 2 : theyTeach.length || youTeach.length ? 1 : 0;
  const pair = score === 2 ? {
    they: theyTeach.find(c => c === selected.theySpeak) ?? theyTeach[0]!,
    you: youTeach.find(c => c === selected.theyWant) ?? youTeach[0]!,
  } : null;
  return { profile, score, theyTeach, youTeach, pair, rotation: rotation(profile.id, Math.floor(now / 86_400_000)) };
}

export function rankPartners(
  profiles: SnapshotProfile[],
  viewer: ViewerLangs | null,
  filters: DirectoryFilters = {},
  now = Date.now(),
  locale: Locale = "en",
): RankedProfile[] {
  const learningCodes = new Set(viewer?.learning_langs.map(l => l.code));
  const nativeCodes = new Set(viewer?.native_langs);
  const query = searchKey(filters.text ?? "");
  const out: RankedProfile[] = [];
  for (const profile of profiles) {
    if (profile.id === viewer?.id || !matchesFilters(profile, filters, query, locale)) continue;
    const row = describePartner(profile, learningCodes, nativeCodes, filters, now);
    if (filters.mutualOnly && viewer && !row.pair) continue;
    out.push(row);
  }

  return out.sort((a, b) =>
    b.score - a.score ||
    freshness[b.profile.activity ?? "month"] - freshness[a.profile.activity ?? "month"] ||
    a.rotation - b.rotation,
  );
}
