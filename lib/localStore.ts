// チェックインと報告を、この端末（localStorage）にためる。デモ用の仮の置き場所。
// あとで Supabase に差し替えるとき、この3つの関数だけを入れかえればよいようにしてある。
// 位置情報はここに入れない（保存するのは、避難所のIDと、報告の文と整理した項目だけ）
import type { ReportItems } from "./parseReport";

export type StoredReport = {
  id: string;
  shelterId: string;
  body: string; // 一言の原文
  items: ReportItems; // 整理した項目
  parser: "rule" | "hosted" | "adaption"; // 設計書 4.1 の reports.parser に合わせる
  isSample: boolean; // デモ用のサンプルか
  createdAt: string; // ISO 8601
  // ここから下は、共有（lib/sharedReports.ts）を使うときだけ入る
  remoteId?: string; // Supabase の reports.id（共有できた報告）
  voter?: string; // 1人1票を数える番号（ほかの人の報告）
  shareStatus?: "sending" | "shared" | "duplicate" | "pending";
};

export type StoreData = {
  checkins: Record<string, string>; // 避難所のID → チェックインした日時
  reports: StoredReport[];
};

const KEY = "safelink-demo-v1";
const EMPTY: StoreData = { checkins: {}, reports: [] };

export function loadStore(): StoreData {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const data = JSON.parse(raw) as Partial<StoreData>;
    // 形がちがうものは使わない（壊れたデータで画面が止まらないように）
    if (typeof data.checkins !== "object" || data.checkins === null) return EMPTY;
    if (!Array.isArray(data.reports)) return EMPTY;
    return { checkins: data.checkins, reports: data.reports };
  } catch {
    return EMPTY;
  }
}

export function saveStore(data: StoreData): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // 保存できない（容量いっぱい、プライベートモードなど）ときも、画面は止めない
  }
}

export function clearStore(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {}
}
