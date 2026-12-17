// コインの7エリア。住所の町名で分ける（エリア名は design-tokens.css にあわせる）。
// 町名に書かれていない 喜久井町・原町・山吹町・箪笥町・北山伏町・北町・津久戸町・水道町 は、
// 「神楽坂（牛込）」に入れた（案。あめみやさんに確認する）
import { distanceMeters, type LatLng } from "./geo";
import type { Shelter } from "./shelters";

export const REGIONS = [
  {
    id: "nishi",
    label: "西新宿",
    full: "西新宿・北新宿",
    coin: "都庁ツインタワーコイン",
    towns: ["西新宿", "北新宿"],
  },
  {
    id: "gyoen",
    label: "新宿御苑",
    full: "新宿・内藤・富久",
    coin: "新宿御苑の桜コイン",
    towns: ["新宿", "内藤町", "富久町"],
  },
  {
    id: "waseda",
    label: "早稲田",
    full: "早稲田・高田馬場・戸山",
    coin: "大隈時計台コイン",
    towns: ["西早稲田", "早稲田", "高田馬場", "戸山"],
  },
  {
    id: "okubo",
    label: "大久保",
    full: "大久保・百人町",
    coin: "つつじコイン",
    towns: ["大久保", "百人町"],
  },
  {
    id: "yotsuya",
    label: "四谷",
    full: "四谷・若松・大京町",
    coin: "迎賓館アーチコイン",
    towns: ["四谷", "若松町", "大京町"],
  },
  {
    id: "kagurazaka",
    label: "神楽坂",
    full: "牛込・市谷・神楽坂",
    coin: "神楽坂の提灯コイン",
    towns: [
      "牛込",
      "市谷",
      "神楽坂",
      "喜久井町",
      "原町",
      "山吹町",
      "箪笥町",
      "北山伏町",
      "北町",
      "津久戸町",
      "水道町",
    ],
  },
  {
    id: "ochiai",
    label: "落合",
    full: "落合・中落合・西落合",
    coin: "おとめ山ホタルコイン",
    towns: ["落合", "下落合", "上落合", "中落合", "西落合"],
  },
] as const;

export type Region = (typeof REGIONS)[number];
export type RegionId = Region["id"];

// コインの対象は、新宿区の避難所だけ。まわりの区は、地図と災害ナビだけに使う。
// 住所が空なのは広域避難場所で、今のデータでは新宿区の中のものだけ
export function isCoinSpot(s: Shelter): boolean {
  return s.address === "" || s.address.startsWith("東京都新宿区");
}

function byAddress(address: string): Region | undefined {
  const town = address.replace("東京都", "").replace("新宿区", "");
  return REGIONS.find((r) => r.towns.some((t) => town.startsWith(t)));
}

// 避難所ID → エリア。住所のない広域避難場所は、いちばん近い避難所と同じエリアにする
export function assignRegions(shelters: Shelter[]): Record<string, Region> {
  const known = shelters.flatMap((s) => {
    const region = byAddress(s.address);
    return region ? [{ s, region }] : [];
  });
  const out: Record<string, Region> = {};
  for (const s of shelters) {
    const region =
      byAddress(s.address) ??
      [...known].sort((a, b) => distanceMeters(s, a.s) - distanceMeters(s, b.s))[0]?.region;
    out[s.id] = region ?? REGIONS[0];
  }
  return out;
}

// エリアの中心（デモで現在地を切りかえるときに使う）
export function regionCenter(
  shelters: Shelter[],
  regions: Record<string, Region>,
  id: RegionId,
): LatLng {
  const list = shelters.filter((s) => regions[s.id].id === id);
  const sum = list.reduce((a, s) => ({ lat: a.lat + s.lat, lng: a.lng + s.lng }), {
    lat: 0,
    lng: 0,
  });
  return { lat: sum.lat / list.length, lng: sum.lng / list.length };
}
