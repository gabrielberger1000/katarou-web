/**
 * Early-thread safety nudge (TASK-6). Runs only on this device, over messages
 * already decrypted here; it sends nothing anywhere and imports nothing that
 * could. It looks at the first NUDGE_WINDOW incoming messages of a
 * conversation for money pivots: payments and transfers, crypto, investment
 * pitches, gift cards.
 *
 * It does not look at app names or links: moving to Zoom, LINE or Discord for
 * calls is normal here (decision-1), and a notice that fired on those would
 * fire in most honest conversations.
 *
 * Patterns run on NFKC-normalized, lowercased text, so full-width input is
 * covered. To add a language, add an entry to NUDGE_CUES; every entry is
 * checked against every message.
 */

export type NudgeCue = "money" | "crypto" | "investment" | "gift_card";

export interface CueSet {
  lang: string;
  cues: Record<NudgeCue, RegExp[]>;
}

export const NUDGE_CUES: readonly CueSet[] = [
  {
    lang: "en",
    cues: {
      money: [
        /\b(western union|moneygram|paypal|venmo|cash ?app|zelle)\b/,
        /\b(wire|bank) transfer/,
        /\b(send|lend|loan|wire|transfer) (me )?(some )?(money|cash|funds)\b/,
        /\b(send|lend|wire|transfer) (me )?([$£€¥] ?\d|\d[\d,.]* ?(dollars|usd|euros?|pounds|yen)\b)/,
        /\b(customs|processing|release|clearance) fees?\b/,
      ],
      crypto: [
        /\b(bitcoin|btc|ethereum|usdt|usdc|tether|binance|coinbase|metamask)\b/,
        /\bcrypto(currency|currencies)?\b/,
        /\b(wallet address|seed phrase)\b/,
      ],
      investment: [
        /\b(investing|investment|investments|investor|forex|fx|passive income|financial freedom)\b/,
        /\btrading (platform|app|account|signals?)\b/,
        /\b(guaranteed|daily|high) (profits?|returns?)\b/,
      ],
      gift_card: [/\b(gift ?cards?|itunes cards?|google play cards?|steam cards?)\b/],
    },
  },
  {
    lang: "ja",
    cues: {
      money: [/送金|振り?込|口座|お金を?(貸|送|振)|手数料を?(払|支払)|入金|出金/],
      crypto: [/仮想通貨|暗号資産|ビットコイン|イーサリアム|テザー|バイナンス/],
      investment: [/投資|為替取引|稼げ|儲か|配当/],
      gift_card: [/ギフトカード|ギフト券|アマゾンギフト|itunesカード|プリペイドカード|電子マネー/],
    },
  },
];

/** Incoming messages per conversation the nudge looks at. */
export const NUDGE_WINDOW = 8;

/** The first cue in this text, or null. */
export function matchNudgeCue(text: string): NudgeCue | null {
  const t = text.normalize("NFKC").toLowerCase();
  for (const set of NUDGE_CUES) {
    for (const [cue, patterns] of Object.entries(set.cues) as [NudgeCue, RegExp[]][]) {
      if (patterns.some((p) => p.test(t))) return cue;
    }
  }
  return null;
}

export interface NudgeHit {
  /** Index into the messages passed in. */
  index: number;
  cue: NudgeCue;
}

/**
 * Where to show the notice: the first of the conversation's first
 * NUDGE_WINDOW incoming messages that carries a cue, or null. `messages` is
 * the whole thread in order. A message that is not shown (failed integrity
 * check, or unreadable) is skipped: not matched, and not counted, so a run of
 * them cannot push a real message out of the window.
 */
export function findNudge(
  messages: readonly { direction: "in" | "out"; text: string; frankingValid?: boolean }[],
  skip?: (index: number) => boolean,
): NudgeHit | null {
  let seen = 0;
  for (let i = 0; i < messages.length && seen < NUDGE_WINDOW; i++) {
    const m = messages[i]!;
    if (m.direction !== "in" || m.frankingValid === false || skip?.(i)) continue;
    seen++;
    const cue = matchNudgeCue(m.text);
    if (cue) return { index: i, cue };
  }
  return null;
}
