"use client";
// 最初に開いたときのタイトル画面。急いでいる人のために、避難ナビへ1タップで行ける
// ボタン操作でのみ進むようにして誤タップを防ぎ、文字は大きめで見やすくしている

export default function TitleScreen({
  onStart,
  onNavi,
}: {
  onStart: () => void;
  onNavi: () => void;
}) {
  return (
    <section
      aria-label="SafeLink タイトル画面"
      className="peace absolute inset-0 z-40 flex flex-col items-center justify-center overflow-y-auto bg-(--surface-base) px-6 py-8 text-center"
      style={{
        backgroundImage:
          "radial-gradient(circle at 50% 34%, rgba(14,165,103,0.14) 0%, transparent 56%), radial-gradient(circle at 82% 86%, rgba(217,155,0,0.14) 0%, transparent 45%)",
      }}
    >
      {/* メインイラストがやさしく上下に浮くアニメーション（動きを控える設定の端末では停止） */}
      <style>{`
        @keyframes slSoftFloat {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-5px); }
        }
        .sl-title-float {
          animation: slSoftFloat 3.6s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .sl-title-float { animation: none; }
        }
      `}</style>

      {/* ① 背景のうっすら地図ラインと探索リング（装飾用） */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
        viewBox="0 0 800 900"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <g stroke="#0ea567" strokeOpacity="0.1" fill="none">
          <path d="M-40 240 L260 180 L540 250 L840 170" strokeWidth="10" strokeLinecap="round" />
          <path d="M160 -20 L210 380 L170 920" strokeWidth="9" strokeLinecap="round" />
          <path d="M620 -20 L570 430 L640 920" strokeWidth="9" strokeLinecap="round" />
          <path d="M-40 640 L340 590 L840 670" strokeWidth="8" strokeLinecap="round" />
          <circle cx="400" cy="340" r="170" strokeWidth="2" strokeDasharray="8 10" />
          <circle cx="400" cy="340" r="250" strokeWidth="1.5" strokeDasharray="6 12" />
        </g>
      </svg>

      <div className="relative z-10 flex w-full max-w-sm flex-col items-center gap-7">
        {/* ② メインイラスト：避難所ピン＋非常口ピクト＋右上の金色コイン星バッジ */}
        <svg
          width="196"
          height="176"
          viewBox="0 0 220 198"
          role="img"
          aria-label="避難所サインとマップピンのイラスト"
        >
          <defs>
            <linearGradient
              id="titlePinGrad"
              x1="45"
              y1="22"
              x2="175"
              y2="174"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#17c07b" />
              <stop offset="100%" stopColor="#098552" />
            </linearGradient>
          </defs>
          {/* 地面の探索リングと周囲のスポット点 */}
          <ellipse cx="110" cy="172" rx="64" ry="16" fill="#0ea567" opacity="0.14" />
          <ellipse cx="110" cy="172" rx="40" ry="9" fill="#0ea567" opacity="0.22" />
          <circle cx="38" cy="112" r="9" fill="#2580e6" opacity="0.24" />
          <circle cx="38" cy="112" r="4.5" fill="#2580e6" />
          <circle cx="184" cy="122" r="10" fill="#0ea567" opacity="0.2" />
          <circle cx="184" cy="122" r="5" fill="#0ea567" />
          {/* 浮き上がる中央ピンとコインバッジ */}
          <g className="sl-title-float">
            <path
              d="M110 22c-36 0-65 28.5-65 64 0 43 52 80 61 86.5a7 7 0 0 0 8 0c9-6.5 61-43.5 61-86.5 0-35.5-29-64-65-64z"
              fill="url(#titlePinGrad)"
              stroke="#ffffff"
              strokeWidth="5"
            />
            <rect x="76" y="49" width="68" height="68" rx="14" fill="#ffffff" opacity="0.16" />
            <path
              d="M124 55h14v56h-14"
              fill="none"
              stroke="#ffffff"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.9"
            />
            <circle cx="107" cy="64" r="6.5" fill="#ffffff" />
            <path
              d="M92 84l9-9 11 4 8-5M104 77l-4 15 12 7 3 11M100 92l-10 13"
              fill="none"
              stroke="#ffffff"
              strokeWidth="5.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="152" cy="38" r="20" fill="#d99b00" stroke="#ffffff" strokeWidth="4" />
            <circle
              cx="152"
              cy="38"
              r="13"
              fill="none"
              stroke="#ffffff"
              strokeWidth="1.8"
              strokeDasharray="3 2.5"
            />
            <path
              d="M152 31.5l1.9 3.8 4.2.6-3 3 .7 4.2-3.8-2-3.8 2 .7-4.2-3-3 4.2-.6z"
              fill="#ffffff"
            />
          </g>
        </svg>

        {/* ③ アプリ名とキャッチコピー（大きめで見やすいサイズ） */}
        <div className="flex flex-col items-center gap-2">
          <h1 className="text-5xl leading-none font-black tracking-tight text-(--ink-primary)">
            Safe<span className="text-(--brand-primary)">Link</span>
          </h1>
          <p className="text-base font-bold tracking-wider text-(--ink-secondary)">
            歩いて備える、避難所ナビ
          </p>
        </div>

        {/* ④⑤ アクションボタン2つ（本家の onStart / onNavi をそのまま呼ぶ） */}
        <div className="mt-1 flex w-full flex-col gap-3">
          <button
            type="button"
            onClick={onStart}
            className="min-h-14 w-full rounded-2xl bg-(--brand-primary) px-5 py-3 text-lg font-black text-white shadow-[0_3px_0_var(--brand-primary-depth),0_8px_18px_rgba(14,165,103,0.24)] active:translate-y-0.5"
          >
            はじめる
          </button>
          <button
            type="button"
            onClick={onNavi}
            className="inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#e4c992] bg-[#fffbf2]/95 px-4 py-3 text-base font-black text-[#854d0e]"
          >
            {/* チェック付き盾アイコン（装飾用） */}
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="shrink-0"
            >
              <path d="M12 2l7 3v6c0 5-3.2 9.4-7 11-3.8-1.6-7-6-7-11V5l7-3z" />
              <path d="M9 12l2 2 4-4" />
            </svg>
            避難ナビをすぐ開く
          </button>
        </div>
      </div>
    </section>
  );
}
