// チェックインできる距離。企画書・CLAUDE.md の決まり（200m以内）
import { distanceMeters, type LatLng } from "./geo";

export const CHECKIN_RADIUS_M = 200;

// 現在地から避難所までの直線距離と、チェックインできるか。判定は端末の中だけで行う
export function checkinStatus(position: LatLng, shelter: LatLng) {
  const meters = distanceMeters(position, shelter);
  return { meters, ok: meters <= CHECKIN_RADIUS_M };
}
