// 位置の計算。地図・リスト・災害モードで共通に使う
export type LatLng = { lat: number; lng: number };

const EARTH_RADIUS_M = 6_371_000;
const WALK_M_PER_MIN = 80; // 不動産の表示で使われる「徒歩1分＝80m」

const toRad = (deg: number) => (deg * Math.PI) / 180;

// 2点の直線距離（メートル）。ハーバーサインの公式
export function distanceMeters(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

// 直線距離から出すので、実際の道のりより短くなる
export function walkMinutes(meters: number): number {
  return Math.max(1, Math.round(meters / WALK_M_PER_MIN));
}

export function formatDistance(meters: number): string {
  const rounded = Math.round(meters / 10) * 10;
  return rounded < 1000 ? `${rounded}m` : `${(meters / 1000).toFixed(1)}km`;
}

// from から見た to の方角（8方向）。災害ナビの「北西方向」に使う
export function directionLabel(from: LatLng, to: LatLng): string {
  const north = to.lat - from.lat;
  // 経度1度の長さは緯度で変わるので、cos をかけてそろえる
  const east = (to.lng - from.lng) * Math.cos(toRad(from.lat));
  const deg = (Math.atan2(east, north) * 180) / Math.PI; // 北が0、東が90
  const names = ["北", "北東", "東", "南東", "南", "南西", "西", "北西"];
  return names[(Math.round(deg / 45) + 8) % 8];
}
