import { cefrAtLeast, type Practice, type CefrLevel, type SnapshotProfile } from "@exchange/shared";
import { compareSchedules, preferenceFit, type Window } from "./availability";

export interface ViewerLangs {
  id: string;
  timezone?: string | null;
  practice?: Practice | null;
  native_langs: string[];
  learning_langs: { code: string; level: CefrLevel }[];
}

export interface DirectoryFilters {
  /** they are a native speaker of this code */
  theySpeak?: string;
  /** they are learning this code */
  theyWant?: string;
  /** minimum CEFR level in the language selected by theyWant */
  minLevel?: CefrLevel;
  /** ISO 3166-1 alpha-2 */
  country?: string;
  /** free-text over name, handle, bio */
  text?: string;
  /** keep only full reciprocal matches (score 2) */
  mutualOnly?: boolean;
  overlapOnly?: boolean;
  activity?: "week" | "month";
  format?: Practice["formats"][number];
  frequency?: Practice["frequency"];
  duration?: number;
}

export interface RankedProfile {
  profile: SnapshotProfile;
  windows: Window[] | null;
  fit: number;
  rotation: number;
  /** 2 = reciprocal match, 1 = one-way, 0 = no language relationship */
  score: 0 | 1 | 2;
  /** languages they natively speak that the viewer is learning */
  theyTeach: string[];
  /** languages the viewer natively speaks that they are learning */
  youTeach: string[];
  /**
   * The two languages for the ⇄ reciprocity chip, or null for no chip.
   * `they` is what they teach (coral), `you` is what they want (amber).
   * Only a true reciprocal match against the viewer's own languages. With no
   * viewer (signed out, or no profile yet) there is no pair: the directory
   * assumes no language corridor for anyone (decision-2, TASK-2).
   */
  pair: { they: string; you: string } | null;
}

function matchesFilters(p: SnapshotProfile, f: DirectoryFilters): boolean {
  if (p.activity === "month" && f.activity !== "month") return false;
  if (f.activity === "week" && p.activity !== "day" && p.activity !== "week") return false;
  if (f.format && !p.practice?.formats.includes(f.format)) return false;
  if (f.frequency && p.practice?.frequency !== f.frequency) return false;
  if (f.duration && p.practice?.duration !== f.duration) return false;
  if (f.theySpeak && !p.native_langs.includes(f.theySpeak)) return false;
  if (f.theyWant) {
    const entry = p.learning_langs.find((l) => l.code === f.theyWant);
    if (!entry) return false;
    if (f.minLevel && !cefrAtLeast(entry.level, f.minLevel)) return false;
  } else if (f.minLevel) {
    // Min level with no target language: any learning entry at or above it.
    if (!p.learning_langs.some((l) => cefrAtLeast(l.level, f.minLevel!))) return false;
  }
  if (f.country && p.country !== f.country) return false;
  if (f.text) {
    const q = f.text.toLowerCase();
    const hay = `${p.display_name} ${p.handle} ${p.bio ?? ""}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

const freshness = { day: 4, week: 3, fortnight: 2, month: 1 };
const overlap = (r: RankedProfile) => r.windows === null ? 1 : r.windows.length ? 2 : 0;

// Stable within the day. Ties rotate instead of rewarding repeated edits.
function rotation(id: string, day: number) {
  let hash = day;
  for (const c of id) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  return hash >>> 0;
}

export function rankPartners(
  profiles: SnapshotProfile[],
  viewer: ViewerLangs | null,
  filters: DirectoryFilters = {},
  now = Date.now(),
): RankedProfile[] {
  const learningCodes = new Set(viewer?.learning_langs.map((l) => l.code) ?? []);
  const nativeCodes = new Set(viewer?.native_langs ?? []);

  const compare = compareSchedules(viewer, now);
  const out: RankedProfile[] = [];
  for (const p of profiles) {
    if (viewer && p.id === viewer.id) continue;
    if (!matchesFilters(p, filters)) continue;

    const theyTeach = p.native_langs.filter((c) => learningCodes.has(c));
    const youTeach = p.learning_langs.map((l) => l.code).filter((c) => nativeCodes.has(c));
    const score: 0 | 1 | 2 =
      theyTeach.length > 0 && youTeach.length > 0 ? 2 : theyTeach.length || youTeach.length ? 1 : 0;

    const pair = score === 2 ? { they: theyTeach[0]!, you: youTeach[0]! } : null;

    // Mutual matches need the viewer's languages; with no viewer the filter
    // is ignored (the page hides the toggle) rather than emptying the list.
    if (filters.mutualOnly && viewer && !pair) continue;
    const windows = compare(p);
    if (filters.overlapOnly && !windows?.length) continue;
    out.push({
      profile: p, score, theyTeach, youTeach, pair, windows,
      fit: preferenceFit(viewer?.practice, p.practice),
      rotation: rotation(p.id, Math.floor(now / 86_400_000)),
    });
  }

  out.sort(
    (a, b) =>
      b.score - a.score ||
      overlap(b) - overlap(a) ||
      b.fit - a.fit ||
      (freshness[b.profile.activity ?? "month"] - freshness[a.profile.activity ?? "month"]) ||
      a.rotation - b.rotation,
  );
  return out;
}
