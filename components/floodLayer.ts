// 洪水の浸水想定（想定最大規模）の重ね表示。ハザードマップポータルサイトのタイルを直接読む。
// 利用条件：出典の表示が必要（公共データ利用規約 第1.0版）
export const FLOOD_TILE_URL =
  "https://disaportaldata.gsi.go.jp/raster/01_flood_l2_shinsuishin_data/{z}/{x}/{y}.png";

export const FLOOD_ATTRIBUTION =
  '出典：<a href="https://disaportal.gsi.go.jp/hazardmapportal/hazardmap/copyright/opendata.html">ハザードマップポータルサイト</a>（洪水浸水想定区域・想定最大規模）';

// 凡例。色はポータルサイトの凡例画像に合わせる（同じ深さに2色ある区分は、両方出す）
export const FLOOD_LEGEND = [
  { label: "0.5m未満", colors: ["#f7f5a9", "#ffffb3"] },
  { label: "0.5〜3m", colors: ["#ffd8c0", "#f8e1a6"] },
  { label: "3〜5m", colors: ["#ffb7b7"] },
  { label: "5〜10m", colors: ["#ff9191"] },
  { label: "10m以上", colors: ["#f285c9", "#dc7adc"] },
];
