import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NUDGE_CUES, NUDGE_WINDOW, findNudge, matchNudgeCue } from "./safetyNudge";

describe("matchNudgeCue: money and crypto pivots", () => {
  it.each([
    ["Can you send me some money for the visa fee?", "money"],
    ["I'll pay you back, just use Western Union", "money"],
    ["Could you wire me $300 tonight?", "money"],
    ["The parcel is held, you only need to pay the customs fee", "money"],
    ["My uncle trades bitcoin, I can show you", "crypto"],
    ["Do you know USDT? It's very stable", "crypto"],
    ["Send it to my wallet address", "crypto"],
    ["I have a great investment opportunity for you", "investment"],
    ["My mentor gives forex signals", "investment"],
    ["This trading platform has guaranteed returns", "investment"],
    ["Can you buy me an iTunes card?", "gift_card"],
    ["Just get a Google Play gift card at any store", "gift_card"],
    ["送金をお願いできますか？", "money"],
    ["口座に振り込んでください", "money"],
    ["一緒に仮想通貨を始めませんか", "crypto"],
    ["ビットコインで簡単に稼げるよ", "crypto"],
    ["いい投資の話があります", "investment"],
    ["アマゾンギフト券を買ってきてくれる？", "gift_card"],
    ["ＵＳＤＴで受け取れますか", "crypto"],
  ] as const)("%s -> %s", (text, cue) => {
    expect(matchNudgeCue(text)).toBe(cue);
  });

  it.each([
    "let's talk on LINE or Discord",
    "Shall we switch to Zoom or Google Meet for a call this weekend?",
    "I use WhatsApp and Telegram for my family.",
    "LINEで通話しませんか？",
    "Here's my Discord for voice chat, see you Saturday",
    "I'm studying cryptography at university.",
    "Ramen was 900 yen and totally worth it.",
    "I send my daughter to a Japanese school on Saturdays.",
    "I invest a lot of time in kanji.",
    "Thanks for the gift you mentioned!",
    "My bank is near the station.",
    "時間をかけて日本語を勉強しています。",
    "ラーメンは900円でした。",
  ])("no cue: %s", (text) => {
    expect(matchNudgeCue(text)).toBeNull();
  });
});

describe("findNudge", () => {
  const msg = (direction: "in" | "out", text: string, frankingValid?: boolean) => ({ direction, text, frankingValid });
  const smallTalk = (n: number) => Array.from({ length: n }, (_, i) => msg("in", `hello ${i}`));

  it("points at the first incoming message that carries a cue", () => {
    const thread = [
      msg("in", "hi! nice to meet you"),
      msg("out", "hi :)"),
      msg("in", "let's talk on LINE or Discord"),
      msg("in", "btw do you invest in crypto?"),
      msg("in", "bitcoin is the future"),
    ];
    expect(findNudge(thread)).toEqual({ index: 3, cue: "crypto" });
  });

  it("looks only at the first NUDGE_WINDOW incoming messages", () => {
    expect(NUDGE_WINDOW).toBe(8);
    const late = [...smallTalk(8), msg("in", "send me money please")];
    expect(findNudge(late)).toBeNull();
    const last = [...smallTalk(7), msg("in", "send me money please")];
    expect(findNudge(last)).toEqual({ index: 7, cue: "money" });
  });

  it("does not count outgoing messages toward the window", () => {
    const thread = [...smallTalk(7), msg("out", "a"), msg("out", "b"), msg("in", "wire me $50")];
    expect(findNudge(thread)?.index).toBe(9);
  });

  it("never matches a message that is not shown", () => {
    expect(findNudge([msg("in", "send me money", false)])).toBeNull();
  });

  it("does not count messages that are not shown toward the window", () => {
    // A modified sender opening with 8 hidden or unreadable rows cannot push a
    // real message out of the window.
    const hidden = Array.from({ length: 8 }, () => msg("in", "", false));
    const thread = [...hidden, ...smallTalk(7), msg("in", "send me money")];
    expect(findNudge(thread)).toEqual({ index: 15, cue: "money" });
  });
});

describe("structure", () => {
  it("covers English and Japanese, each with every cue", () => {
    expect(NUDGE_CUES.map((c) => c.lang)).toEqual(expect.arrayContaining(["en", "ja"]));
    for (const set of NUDGE_CUES) {
      for (const cue of ["money", "crypto", "investment", "gift_card"] as const) {
        expect(set.cues[cue].length, `${set.lang}.${cue}`).toBeGreaterThan(0);
      }
    }
  });

  it("is a pure local helper: no imports, no network, about 2 KB of code", () => {
    const src = readFileSync(new URL("./safetyNudge.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/^\s*import\s/m);
    expect(src).not.toMatch(/\b(fetch|XMLHttpRequest|WebSocket|supabase|navigator\.sendBeacon)\b/);
    const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    expect(code.length).toBeLessThan(3000);
  });
});
