// 災害モードの候補の決め方（設計書 6章）。点数が小さいほど、上位に出す。
// 点数の数字は仮。12/18 の話し合いで、デモで自然な順になるか確かめて調整する。
// 守ること：どんなに点数が悪くても、候補から消さない
import { distanceMeters, formatDistance, type LatLng } from "./geo";
import { nearestShelters } from "./nearest";
import type { ReportItems } from "./parseReport";
import type { Shelter } from "./shelters";

export type Condition = "wheelchair" | "pet" | "elderly" | "fire";

export const CONDITION_LABELS: Record<Condition, string> = {
  wheelchair: "車いす",
  pet: "ペット",
  elderly: "高齢者",
  fire: "大規模な火事",
};

export type Candidate = {
  shelter: Shelter;
  meters: number; // 直線距離
  score: number; // 小さいほど良い
  reasons: string[]; // 選んだ理由（点数を動かした理由を、すべて入れる）
};

const POOL_SIZE = 20; // 現在地から近い順に、まず20件まで取る

type Adjustment = { points: number; reason: string };

// 条件ごとの足し引き。報告がない項目は 0 点で、理由に「まだ確かな情報なし」と出す
function adjust(condition: Condition, shelter: Shelter, items: ReportItems): Adjustment | null {
  switch (condition) {
    case "wheelchair": {
      const v = items["バリアフリー"];
      if (v === "○")
        return { points: -300, reason: "バリアフリー ○ の報告があります（順位が上がる）" };
      if (v === "×")
        return { points: 2000, reason: "バリアフリー × の報告があります（順位が下がる）" };
      return { points: 0, reason: "バリアフリー：まだ確かな情報なし" };
    }
    case "pet": {
      const v = items["ペット"];
      if (v === "可") return { points: -250, reason: "ペット可の報告があります（順位が上がる）" };
      if (v === "不可")
        return { points: 1500, reason: "ペット不可の報告があります（順位が下がる）" };
      return { points: 0, reason: "ペット：まだ確かな情報なし" };
    }
    case "elderly": {
      const v = items["トイレ"];
      if (v === "洋式あり" || v === "多目的あり")
        return { points: -200, reason: `トイレ：${v}の報告があります（順位が上がる）` };
      if (v === "和式のみ")
        return { points: 600, reason: "トイレ：和式のみの報告があります（順位が下がる）" };
      return { points: 0, reason: "トイレ：まだ確かな情報なし" };
    }
    case "fire":
      return shelter.kind === "wide"
        ? { points: -400, reason: "広域避難場所です。大規模な火事に対応しています（順位が上がる）" }
        : null;
  }
}

// 近い順に20件を取り、条件で点数を動かして並べなおす。同点は、近い順→名前順
export function rankShelters(
  from: LatLng,
  shelters: Shelter[],
  itemsById: Record<string, ReportItems>,
  conditions: Condition[],
): Candidate[] {
  return nearestShelters(from, shelters, POOL_SIZE)
    .map((s) => {
      const items = itemsById[s.id] ?? {};
      let score = distanceMeters(from, s);
      const reasons = [`現在地から約${formatDistance(s.meters)}（直線）`];
      for (const c of conditions) {
        const a = adjust(c, s, items);
        if (a) {
          score += a.points;
          reasons.push(a.reason);
        }
      }
      return { shelter: s, meters: s.meters, score, reasons };
    })
    .sort(
      (a, b) =>
        a.score - b.score ||
        a.meters - b.meters ||
        a.shelter.name.localeCompare(b.shelter.name, "ja"),
    );
}
