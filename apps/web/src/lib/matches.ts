import type { CefrLevel, Interest, Practice, SnapshotProfile } from "@exchange/shared";
import { describePartner, type LanguagePair, type RankedProfile, type ViewerLangs } from "./search";

export const criteria = ["format", "level", "interest", "beginner"] as const;
export type Criterion = typeof criteria[number];
export interface Preferences {
  format?: Practice["formats"][number];
  level?: CefrLevel;
  interest?: Interest;
  beginner?: boolean;
  required: Criterion[];
}

export function removePreference(p: Preferences, key: Criterion): Preferences {
  return { ...p, [key]: undefined, required: p.required.filter(k => k !== key) };
}

export interface Evidence {
  matches: Criterion[];
  gaps: Criterion[];
  language: string;
  level: CefrLevel | null;
}

export type PartnerRow = RankedProfile & { evidence?: Evidence };

// An unselected side means any of the viewer's languages on that side.
// Never fill in a language for a guest or an incomplete profile.
export function matchLanguages(viewer: ViewerLangs | null, pair: LanguagePair) {
  return {
    learning: new Set(pair.theySpeak ? [pair.theySpeak] : viewer?.learning_langs.map(l => l.code)),
    native: new Set(pair.theyWant ? [pair.theyWant] : viewer?.native_langs),
  };
}

export function matchPartners(
  profiles: SnapshotProfile[], viewer: ViewerLangs | null, pair: LanguagePair,
  prefs: Preferences, now = Date.now(),
): (RankedProfile & { evidence: Evidence })[] {
  const { learning, native } = matchLanguages(viewer, pair);
  if (!learning.size || !native.size) return [];
  const selected = criteria.filter(k => prefs[k]);
  const rows = [];
  for (const profile of profiles) {
    if (profile.id === viewer?.id) continue;
    const row = describePartner(profile, learning, native, pair, now);
    if (!row.pair) continue;

    // Multiple reciprocal pairs still yield one person and at most one
    // level point. Explain the specific language that earned it.
    const languages = profile.learning_langs.filter(l => native.has(l.code));
    const { code, level } = languages.find(l => l.level === prefs.level)
      ?? languages.find(l => l.level) ?? languages[0]!;
    row.pair.you = code;
    const met = {
      format: prefs.format && profile.practice?.formats.includes(prefs.format),
      level: level === prefs.level,
      interest: prefs.interest && profile.interests?.includes(prefs.interest),
      beginner: profile.welcomes_beginners,
    };
    const matches = selected.filter(k => met[k]);
    const gaps = selected.filter(k => !met[k]);
    if (gaps.some(k => prefs.required.includes(k))) continue;
    rows.push({ ...row, evidence: { matches, gaps, language: code, level } });
  }
  // Only explicit preferences affect fit. Rotate equal results daily.
  return rows.sort((a, b) => b.evidence.matches.length - a.evidence.matches.length || a.rotation - b.rotation);
}

export function savedPartners(profiles: SnapshotProfile[], viewer: ViewerLangs | null, ids: string[]) {
  const byId = new Map(profiles.map(p => [p.id, p]));
  const { learning, native } = matchLanguages(viewer, {});
  const rows: RankedProfile[] = [];
  for (const id of ids) {
    const p = byId.get(id);
    if (p && id !== viewer?.id) rows.push(describePartner(p, learning, native, {}, 0));
  }
  return rows;
}
