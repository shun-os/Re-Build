// 避難所ごとの「集まった項目」。多くの人が同じ答えの項目を、確かな情報にする（多数決）。
// 数字（3人、7割、20人）は仮。デモで試して調整する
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

export const MIN_VOTERS = 3; // これより少ないと「確認中」
const AGREE_RATIO = 0.7; // この割合以上が同じ答えなら「確か」
const RECENT_VOTERS = 20; // 状況は変わるので、新しい順にこの人数だけ数える

export type Tally = {
  key: (typeof ITEM_KEYS)[number];
  value: string; // いちばん多い答え（同数なら新しいほう）
  agree: number; // その答えの人数
  total: number; // 数えた人数
  status: "confirmed" | "checking" | "split"; // 確か／確認中／意見が分かれている
  hasSample: boolean;
};

export function tally(reports: StoredReport[]): Tally[] {
  const newestFirst = [...reports].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return ITEM_KEYS.flatMap((key) => {
    // 1人1票（同じ人は、いちばん新しい答えだけ）。
    // サンプルは1件を1人、ほかの人の報告は voter（共有の番号）ごとに1人、この端末の報告はまとめて1人と数える
    const votes = new Map<string, StoredReport>();
    for (const r of newestFirst) {
      const voter = r.isSample ? r.id : (r.voter ?? "this-device");
      if (r.items[key] !== undefined && !votes.has(voter)) votes.set(voter, r);
    }
    const recent = [...votes.values()].slice(0, RECENT_VOTERS);
    if (recent.length === 0) return [];

    const counts = new Map<string, number>();
    for (const r of recent) {
      const v = r.items[key]!;
      counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    // sort は同数の順番を変えないので、新しい答えが先に残る
    const [value, agree] = [...counts].sort((a, b) => b[1] - a[1])[0];
    const total = recent.length;
    const status =
      total < MIN_VOTERS ? "checking" : agree / total >= AGREE_RATIO ? "confirmed" : "split";
    return [{ key, value, agree, total, status, hasSample: recent.some((r) => r.isSample) }];
  });
}

// 災害モードの点数などに使うのは、確かな情報だけ
export function summarize(reports: StoredReport[]): ReportItems {
  const summary: ReportItems = {};
  for (const t of tally(reports)) {
    if (t.status === "confirmed") summary[t.key] = t.value;
  }
  return summary;
}
