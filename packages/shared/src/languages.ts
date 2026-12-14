/**
 * ISO 639-1 subset offered in the UI. Extend freely — codes are stored as-is,
 * so removing a code later requires a data migration. `name` is the English
 * exonym, `name_ja` the Japanese exonym, `autonym` the language's own name
 * (locale-independent).
 *
 * TODO(native-review): the Japanese exonyms are standard but unverified — have
 * a native speaker sanity-check before public launch.
 */
export interface Language {
  code: string;
  name: string;
  name_ja: string;
  autonym: string;
}

/** UI locales that carry a localized language name. Matches the web app's Locale. */
export type UiLocale = "en" | "ja";

export const LANGUAGES: Language[] = [
  { code: "en", name: "English", name_ja: "英語", autonym: "English" },
  { code: "es", name: "Spanish", name_ja: "スペイン語", autonym: "Español" },
  { code: "fr", name: "French", name_ja: "フランス語", autonym: "Français" },
  { code: "de", name: "German", name_ja: "ドイツ語", autonym: "Deutsch" },
  { code: "it", name: "Italian", name_ja: "イタリア語", autonym: "Italiano" },
  { code: "pt", name: "Portuguese", name_ja: "ポルトガル語", autonym: "Português" },
  { code: "ru", name: "Russian", name_ja: "ロシア語", autonym: "Русский" },
  { code: "ja", name: "Japanese", name_ja: "日本語", autonym: "日本語" },
  { code: "zh", name: "Chinese (Mandarin)", name_ja: "中国語（標準中国語）", autonym: "中文" },
  { code: "ko", name: "Korean", name_ja: "韓国語", autonym: "한국어" },
  { code: "ar", name: "Arabic", name_ja: "アラビア語", autonym: "العربية" },
  { code: "hi", name: "Hindi", name_ja: "ヒンディー語", autonym: "हिन्दी" },
  { code: "tr", name: "Turkish", name_ja: "トルコ語", autonym: "Türkçe" },
  { code: "nl", name: "Dutch", name_ja: "オランダ語", autonym: "Nederlands" },
  { code: "pl", name: "Polish", name_ja: "ポーランド語", autonym: "Polski" },
  { code: "sv", name: "Swedish", name_ja: "スウェーデン語", autonym: "Svenska" },
  { code: "no", name: "Norwegian", name_ja: "ノルウェー語", autonym: "Norsk" },
  { code: "da", name: "Danish", name_ja: "デンマーク語", autonym: "Dansk" },
  { code: "fi", name: "Finnish", name_ja: "フィンランド語", autonym: "Suomi" },
  { code: "el", name: "Greek", name_ja: "ギリシャ語", autonym: "Ελληνικά" },
  { code: "cs", name: "Czech", name_ja: "チェコ語", autonym: "Čeština" },
  { code: "uk", name: "Ukrainian", name_ja: "ウクライナ語", autonym: "Українська" },
  { code: "he", name: "Hebrew", name_ja: "ヘブライ語", autonym: "עברית" },
  { code: "th", name: "Thai", name_ja: "タイ語", autonym: "ไทย" },
  { code: "vi", name: "Vietnamese", name_ja: "ベトナム語", autonym: "Tiếng Việt" },
  { code: "id", name: "Indonesian", name_ja: "インドネシア語", autonym: "Bahasa Indonesia" },
  { code: "fa", name: "Persian", name_ja: "ペルシャ語", autonym: "فارسی" },
  { code: "ro", name: "Romanian", name_ja: "ルーマニア語", autonym: "Română" },
  { code: "hu", name: "Hungarian", name_ja: "ハンガリー語", autonym: "Magyar" },
  { code: "ca", name: "Catalan", name_ja: "カタルーニャ語", autonym: "Català" },
];

const byCode = new Map(LANGUAGES.map((l) => [l.code, l]));

/** Localized exonym for a language code, falling back to the code itself. */
export const languageName = (code: string, locale: UiLocale = "en"): string => {
  const l = byCode.get(code);
  if (!l) return code;
  return locale === "ja" ? l.name_ja : l.name;
};

/** The language's own name (日本語, English, Français) — never translated. */
export const languageAutonym = (code: string): string => byCode.get(code)?.autonym ?? code;
