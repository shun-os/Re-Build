// 項目（バリアフリー・段差・トイレ・ペット・夜の明るさ・入口）のアイコン。
// 文字より場所を取らないので、「集まった情報」の行を短くできる。
// 画像ファイルは使わず SVG をコードに書く（オフラインでも出る・読み込みが増えない）。
// アイコンだけでは伝わらない人のために、name を role="img" の読み上げ名にする
import type { ReactNode } from "react";
import type { ITEM_KEYS } from "@/lib/summary";

type Key = (typeof ITEM_KEYS)[number];

const PATHS: Record<Key, ReactNode> = {
  // 車いす
  バリアフリー: (
    <>
      <circle cx="11" cy="4.5" r="1.8" />
      <path d="M11 8v6h5l2.5 5" />
      <path d="M8 11.5A5.5 5.5 0 1 0 15 19" />
    </>
  ),
  // 階段
  段差: <path d="M3 20h5v-5h5v-5h5V5h3" />,
  // トイレ（便器）
  トイレ: (
    <>
      <path d="M8 3h8v5H8z" />
      <path d="M5 11h14c0 4-2.5 6-7 6s-7-2-7-6z" />
      <path d="M10 17v4h4v-4" />
    </>
  ),
  // 肉球
  ペット: (
    <>
      <circle cx="6" cy="10.5" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="10" cy="6.5" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="14" cy="6.5" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="18" cy="10.5" r="1.7" fill="currentColor" stroke="none" />
      <path d="M12 12c-3 0-5 3-5 5 0 2 2 2 5 1 3 1 5 1 5-1 0-2-2-5-5-5z" />
    </>
  ),
  // 月
  夜の明るさ: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />,
  // ドア
  入口: (
    <>
      <path d="M6 21V4h9v17" />
      <path d="M3 21h18" />
      <circle cx="12.5" cy="12.5" r="0.8" fill="currentColor" />
    </>
  ),
};

export default function ItemIcon({ name, size = 28 }: { name: Key; size?: number }) {
  return (
    <svg
      role="img"
      aria-label={name}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <title>{name}</title>
      {PATHS[name]}
    </svg>
  );
}
