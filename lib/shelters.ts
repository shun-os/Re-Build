// 避難所の型と、CSVの読み取り。ファイルは開かないので、画面側からも使える
import type { LatLng } from "./geo";

export type ShelterKind = "shelter" | "wide"; // 指定避難所／広域避難場所

export type Shelter = LatLng & {
  id: string; // 名前をそのままIDにする。並び順が変わってもスタンプがずれない
  name: string;
  kind: ShelterKind;
  address: string; // 広域避難場所は空
};

const KINDS: Record<string, ShelterKind> = {
  指定避難所: "shelter",
  広域避難場所: "wide",
};

const HEADER = "name,kind,lat,lng,address";

// 今のCSVは値の中にカンマや引用符がないので、カンマで区切るだけにする。
// 想定と違う行は、黙って飛ばさずエラーにする（避難先が消えるのを防ぐ）
export function parseShelters(csv: string): Shelter[] {
  const [header, ...lines] = csv
    .replace(/^\uFEFF/, "")
    .trim()
    .split(/\r?\n/);
  if (header !== HEADER) throw new Error(`避難所CSVの見出しが違います: ${header}`);

  const ids = new Set<string>();
  return lines.map((line, i) => {
    const fail = (reason: string): never => {
      throw new Error(`避難所CSVの${i + 2}行目: ${reason}`);
    };
    const cols = line.split(",");
    if (cols.length !== 5 || line.includes('"')) fail("列の形が違います");

    const [name, kindLabel, latText, lngText, address] = cols;
    const kind = KINDS[kindLabel];
    const lat = Number(latText);
    const lng = Number(lngText);
    if (!name) fail("名前がありません");
    if (!kind) fail(`種類がわかりません（${kindLabel}）`);
    // 日本のおおよその範囲。空欄（0になる）や緯度と経度の入れ違いを見つける
    if (!(lat >= 20 && lat <= 46)) fail("緯度がおかしいです");
    if (!(lng >= 122 && lng <= 154)) fail("経度がおかしいです");
    if (ids.has(name)) fail(`名前が重複しています（${name}）`);
    ids.add(name);

    return { id: name, name, kind, lat, lng, address };
  });
}
