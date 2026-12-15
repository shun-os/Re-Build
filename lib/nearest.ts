// 現在地から近い順に、避難所を並べる。画面を作る側（地図・リスト・災害モード）で共通に使う。
// サーバーには何も送らず、端末の中で計算する（設計書 4.4）
import { distanceMeters, type LatLng } from "./geo";
import type { Shelter } from "./shelters";

export type ShelterWithDistance = Shelter & { meters: number }; // 直線距離（メートル）

// 元の配列は並べかえない。同じ距離のときは、名前の順にして、毎回同じ順番にする
export function nearestShelters(
  from: LatLng,
  shelters: Shelter[],
  limit: number,
): ShelterWithDistance[] {
  return shelters
    .map((s) => ({ ...s, meters: distanceMeters(from, s) }))
    .sort((a, b) => a.meters - b.meters || a.name.localeCompare(b.name, "ja"))
    .slice(0, limit);
}
