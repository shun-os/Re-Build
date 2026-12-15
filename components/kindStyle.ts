// 避難所の種類ごとの見た目。色だけに頼らないよう、円の大きさと凡例の文字でも種類がわかるようにする
// （Leaflet を読み込まないファイルにして、サーバー側の画面からも使えるようにしている）
import type { ShelterKind } from "@/lib/shelters";

export const KIND_STYLE: Record<ShelterKind, { label: string; color: string; radius: number }> = {
  shelter: { label: "指定避難所", color: "#0a7a4b", radius: 8 },
  wide: { label: "広域避難場所", color: "#d9520f", radius: 12 },
};
