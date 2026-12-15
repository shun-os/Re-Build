// 避難所ごとの「集まった項目」。設計書 4.2 の shelter_summary と同じ考え方：
// 項目ごとに、一番新しい報告の値を使う
import type { StoredReport } from "./localStore";
import type { ReportItems } from "./parseReport";

// 項目の順番。CLAUDE.md 7章・設計書 5.1 と同じ（あとで lib/reportItems.ts に1か所にまとめる案）
export const ITEM_KEYS = [
  "バリアフリー",
  "段差",
  "トイレ",
  "ペット",
  "夜の明るさ",
  "入口",
] as const;

export function summarize(reports: StoredReport[]): ReportItems {
  const newestFirst = [...reports].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const summary: ReportItems = {};
  for (const key of ITEM_KEYS) {
    const hit = newestFirst.find((r) => r.items[key] !== undefined);
    if (hit) summary[key] = hit.items[key];
  }
  return summary;
}
