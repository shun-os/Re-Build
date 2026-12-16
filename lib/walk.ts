// 「今日のまち歩き」の3テーマと、今週のおさんぽの数え方。
// どれも仮の決まり（雨宮さんの画面をもとにした案）。HTMLを受け取ったら合わせて直す
import { nearestShelters } from "./nearest";
import type { LatLng } from "./geo";
import type { ReportItems } from "./parseReport";
import type { Region } from "./regions";
import type { Shelter } from "./shelters";

export const THEMES = [
  { id: "near", label: "5分ちょい寄り", note: "近くの未刻印スポットへ、ちょっとした散歩ついでに" },
  {
    id: "other",
    label: "別ルート開拓",
    note: "いつもの避難所が混んだとき用に、別の方角・エリアの道を確認",
  },
  {
    id: "night",
    label: "夜の明るさ確認",
    note: "夕方・夜の帰り道に、街灯や入口の明るさをたしかめる",
  },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

type Input = {
  position: LatLng;
  shelters: Shelter[];
  regions: Record<string, Region>;
  checkins: Record<string, string>;
  itemsById: Record<string, ReportItems>;
};

// テーマごとの今日の目的地。条件に合う中で、いちばん近い1件（なければ undefined）
export function pickTarget(theme: ThemeId, i: Input) {
  const here = i.regions[nearestShelters(i.position, i.shelters, 1)[0].id].id;
  const list = i.shelters.filter((s) => {
    if (theme === "night") return i.itemsById[s.id]?.["夜の明るさ"] === undefined;
    if (i.checkins[s.id]) return false;
    return theme === "near" || i.regions[s.id].id !== here;
  });
  return nearestShelters(i.position, list, 1)[0];
}

// 今週の始まり（月曜の0時）
export function weekStart(now = new Date()): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

export function countThisWeek(dates: string[], now = new Date()): number {
  const from = weekStart(now).getTime();
  return dates.filter((d) => new Date(d).getTime() >= from).length;
}

// 「別の方角・エリアのルートを確認」の記録：今いるエリアの外を目的地にした日時（避難所IDごと）
const ROUTES_KEY = "safelink-routes";

export function loadRoutes(): Record<string, string> {
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(ROUTES_KEY) ?? "{}");
    return v && typeof v === "object" ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function saveRoutes(routes: Record<string, string>): void {
  try {
    window.localStorage.setItem(ROUTES_KEY, JSON.stringify(routes));
  } catch {}
}
