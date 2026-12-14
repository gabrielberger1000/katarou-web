/**
 * Deterministic screening of public profile text (bio and display_name) for
 * contact details: links, phone numbers and messaging-app contact drops.
 *
 * The rules target contact drops, not vocabulary: a bare mention of an app
 * ("I use LINE"), the word "line" in prose, and short numbers such as years
 * or test scores all pass. Deliberately obfuscated details are the LLM
 * triage's job (TASK-5).
 *
 * ONE SOURCE, TWO ENGINES. Each pattern runs unchanged in JavaScript and in
 * Postgres (public.profile_text_violation in 0012_snapshot_and_profile_text.sql),
 * against text normalized the same way in both: NFKC (full-width letters,
 * digits and punctuation become ASCII) and then lowercase. So the patterns
 * stay in the subset both engines read alike: no \b (a backspace in Postgres;
 * word edges are written as lookarounds), no `.` wildcard, no flags. The
 * migration holds these exact strings, and the shared accept/reject list in
 * profile-text-cases.ts runs in both Vitest and pgTAP, so the two cannot
 * drift apart.
 */

/** Latin-script app names, longest first. Matched as whole words. */
const LATIN_APPS = [
  "whats app", "whatsapp", "telegram", "wechat", "weixin", "instagram", "insta", "ig",
  "kakao talk", "kakaotalk", "kakao", "line",
];
/** The same without "line", whose bare "line: ..." is ordinary prose ("bottom line: ..."). */
const LATIN_APPS_NOT_LINE = LATIN_APPS.filter((a) => a !== "line");
/** CJK and Hangul app names. No word edges in these scripts. */
const CJK_APPS = ["微信", "카카오톡", "카톡", "ライン", "らいん"];

const NOT_WORD_BEFORE = "(?<![a-z0-9])";
const NOT_WORD_AFTER = "(?![a-z0-9])";
const alt = (xs: string[]) => xs.join("|");
const app = (latin: string[]) =>
  `(?:${NOT_WORD_BEFORE}(?:${alt(latin)})${NOT_WORD_AFTER}|${alt(CJK_APPS)})`;
const APP = app(LATIN_APPS);
const APP_NOT_LINE = app(LATIN_APPS_NOT_LINE);
/** Something shaped like an account id. */
const ID = "[a-z0-9][a-z0-9._-]{2,}";
/** An id that has a letter and a digit or underscore ("kenji_88", not "2024" or "and"). */
const ID_WITH_MARK = "(?=[a-z0-9._-]*[a-z])(?=[a-z0-9._-]*[0-9_])[a-z0-9._-]{4,}";

const LINK = [
  "https?://",
  "www\\.",
  // a host on a top-level domain common in contact links (not .net or .js:
  // "ASP.NET" and "Node.js" are ordinary bio words)
  "[a-z0-9-]+\\.(?:com|org|io|jp|ly|gg|ee|xyz|info|link|kr|cn|tw|hk|ru)" + NOT_WORD_AFTER,
  // the messaging apps' own short links
  NOT_WORD_BEFORE + "(?:t|wa|line|telegram)\\.me" + NOT_WORD_AFTER,
  "instagr\\.am",
  // an email address
  "[a-z0-9._%+-]+@[a-z0-9-]+\\.[a-z]{2,}",
].join("|");

/**
 * Nine or more digits, allowing up to two separators between them (space,
 * dot, parentheses, plus, hyphens and dashes, the katakana long mark).
 * "2019-2024" (8 digits) passes; "090-1234-5678" does not.
 */
const PHONE = "[0-9](?:[ .()+‐−–—ー-]{0,2}[0-9]){8,}";

const CONTACT = [
  // "LINE ID: kenji", "my wechat id is kenji88"
  `${APP}\\s*(?:id|account|acct|handle|username)${NOT_WORD_AFTER}\\s*(?:is\\s+|[@:=]\\s*)?@?${ID}`,
  // "IG: @kenji.travels", "telegram @kenji"
  `${APP}\\s*[:=]?\\s*@[a-z0-9._-]{2,}`,
  // "LINE: kenji_88", "instagram kenji_photo"
  `${APP}\\s*[:=]?\\s*${ID_WITH_MARK}`,
  // "kakaotalk: kenji" (any app but line, after a colon)
  `${APP_NOT_LINE}\\s*[:=]\\s*${ID}`,
  // "add me on LINE", "follow me on IG", "add my whatsapp"
  `${NOT_WORD_BEFORE}(?:add|find|follow|message|msg|contact|text|dm|reach|hit)\\s+me\\s+(?:up\\s+)?(?:on|via|at|through|thru|in)\\s+(?:my\\s+)?${APP}`,
  `${NOT_WORD_BEFORE}(?:add|follow)\\s+my\\s+${APP}`,
  // Japanese: "LINE交換", "ライン追加", "LINEのID教えて"
  `(?:${NOT_WORD_BEFORE}line|ライン|らいん)\\s*(?:の\\s*)?(?:id\\s*)?(?:交換|追加|教えて)`,
  // Korean: "카톡 아이디", "카톡 추가"
  `(?:카카오톡|카톡|${NOT_WORD_BEFORE}kakao(?:\\s*talk)?)\\s*(?:아이디|id|추가|친추)`,
  // Chinese: "加我微信", "微信号"
  `加我?\\s*(?:微信|vx|wx|wechat|weixin|line|whatsapp|telegram)|(?:微信|wechat|weixin)\\s*号`,
].join("|");

export const PROFILE_TEXT_VIOLATIONS = ["text_has_link", "text_has_phone", "text_has_contact"] as const;
export type ProfileTextViolation = (typeof PROFILE_TEXT_VIOLATIONS)[number];

/** Checked in this order; the first match names the violation. */
export const PROFILE_TEXT_RULES: readonly { code: ProfileTextViolation; pattern: string }[] = [
  { code: "text_has_link", pattern: LINK },
  { code: "text_has_phone", pattern: PHONE },
  { code: "text_has_contact", pattern: CONTACT },
];

const COMPILED = PROFILE_TEXT_RULES.map((r) => ({ code: r.code, re: new RegExp(r.pattern) }));

/** Sync: lower(normalize(text, NFKC)) in profile_text_violation(). */
export const normalizeProfileText = (text: string): string => text.normalize("NFKC").toLowerCase();

/** The first rule the text breaks, or null when it is clean. */
export function profileTextViolation(text: string | null): ProfileTextViolation | null {
  if (text === null) return null;
  const t = normalizeProfileText(text);
  return COMPILED.find((r) => r.re.test(t))?.code ?? null;
}
