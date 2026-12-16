"use client";
// 最初に開いたときのタイトル画面。急いでいる人のために、避難ナビへ1タップで行ける
import { primaryButton } from "./ui";

export default function TitleScreen({
  onStart,
  onNavi,
}: {
  onStart: () => void;
  onNavi: () => void;
}) {
  return (
    <div className="peace absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 overflow-y-auto bg-(--surface-base) p-8 text-center">
      {/* ピンと、非常口へ向かう人の絵（このアプリ用に描いたもの） */}
      <svg viewBox="0 0 120 140" width="150" aria-hidden="true">
        <path
          d="M60 134C38 112 14 88 14 58a46 46 0 0 1 92 0c0 30-24 54-46 76Z"
          fill="#0ea567"
          stroke="#fff"
          strokeWidth="6"
        />
        <g stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M52 50l10 4 6 12 10 3M62 54l-8 18 12 10 2 14M54 72l-8 12H34M52 50l-12 6-3 10" />
          <path d="M82 34v60" />
        </g>
        <circle cx="62" cy="36" r="7" fill="#fff" />
      </svg>
      <h1 className="text-5xl font-black">
        Safe<span className="text-(--brand-primary)">Link</span>
      </h1>
      <p className="text-lg font-bold text-(--ink-secondary)">歩いて備える、避難所ナビ</p>
      <div className="w-full max-w-sm space-y-3">
        <button type="button" className={primaryButton} onClick={onStart}>
          はじめる
        </button>
        <button
          type="button"
          onClick={onNavi}
          className="min-h-13 w-full rounded-2xl border-2 border-[#e4c992] bg-[#fffbf2] text-lg font-black text-[#854d0e]"
        >
          避難ナビをすぐ開く
        </button>
      </div>
    </div>
  );
}
