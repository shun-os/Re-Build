// 報告の文を項目に整理する「窓口」の中身（設計書 5.2・5.3）。サーバー側で使う。
// 上から順に試す：Adaption で学習したモデル → Adaption のホストモデル → 簡易ルール。
// 1つの方法に3秒以内に返事がなければ、次へ進む。最後は簡易ルールなので、必ず何かを返す。
//
// 【まだ未接続】Adaption のモデルを呼ぶ部分は、呼び出しの形（URL・入力・出力）が
// 運営の返事で決まってから書く。いまは、どの AI も「未接続」で失敗するので、必ず簡易ルールになる。
import { parseReport, type ReportItems } from "./parseReport";
import { ITEM_KEYS } from "./summary";

export type ParserName = "adaption" | "hosted" | "rule";
export type ParseResult = { items: ReportItems; parser: ParserName };

const TIMEOUT_MS = 3000;

// AI の返事が、決めた項目と値の形かを確かめる。形がちがえば null（次の方法へ）。
// 値のルールは、scripts/check-adaption-data.mjs と同じ（あとで1か所にまとめる案。設計書 5.1）
const VALUE_OK: Record<(typeof ITEM_KEYS)[number], (v: string) => boolean> = {
  バリアフリー: (v) => ["○", "×", "不明"].includes(v),
  段差: (v) => v === "なし" || v === "あり" || /^あり（[0-9]+段）$/.test(v),
  トイレ: (v) => ["洋式あり", "和式のみ", "和式あり", "多目的あり"].includes(v),
  ペット: (v) => ["可", "不可", "不明"].includes(v),
  夜の明るさ: (v) => ["明るい", "暗い"].includes(v),
  入口: (v) => v.trim() !== "",
};

export function validateItems(value: unknown): ReportItems | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const out: ReportItems = {};
  for (const [key, v] of Object.entries(value)) {
    if (!(ITEM_KEYS as readonly string[]).includes(key)) return null; // 使えない項目
    if (typeof v !== "string") return null;
    if (!VALUE_OK[key as (typeof ITEM_KEYS)[number]](v)) return null; // 使えない値
  }
  // 順番は、決めた順に並べなおして返す
  for (const key of ITEM_KEYS) {
    const v = (value as Record<string, unknown>)[key];
    if (typeof v === "string") out[key] = v;
  }
  return out;
}

type AiParser = { name: "adaption" | "hosted"; parse: (text: string) => Promise<unknown> };

const AI_PARSERS: AiParser[] = [
  {
    name: "adaption",
    parse: async () => {
      if (!process.env.ADAPTION_MODEL_ENDPOINT) throw new Error("ADAPTION_MODEL_ENDPOINT が未設定");
      throw new Error("未接続：呼び出しの形は、運営の返事のあとに書く");
    },
  },
  {
    name: "hosted",
    parse: async () => {
      if (!process.env.LLM_API_KEY) throw new Error("LLM_API_KEY が未設定");
      throw new Error("未接続：Adaption のホストモデルの呼び出しは、これから書く");
    },
  },
];

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("時間切れ")), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

export async function parseWithFallback(text: string): Promise<ParseResult> {
  for (const parser of AI_PARSERS) {
    try {
      const items = validateItems(await withTimeout(parser.parse(text), TIMEOUT_MS));
      if (items) return { items, parser: parser.name };
    } catch {
      // 次の方法へ。失敗の理由は、ここでは画面に出さない
    }
  }
  return { items: parseReport(text), parser: "rule" };
}
