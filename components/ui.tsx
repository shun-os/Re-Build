"use client";
// ホームで共通に使う部品（下から出るシート、コインの絵、ボタンの見た目）
import type { RegionId } from "@/lib/regions";

export const primaryButton =
  "min-h-13 w-full rounded-2xl bg-(--brand-primary) px-5 py-3 text-lg font-black text-white shadow-[0_3px_0_var(--brand-primary-depth)] disabled:opacity-40";
export const subButton =
  "min-h-12 w-full rounded-2xl border-2 border-(--border-subtle) bg-(--surface-base) px-4 py-2 text-lg font-bold disabled:opacity-40";

export function CoinIcon({
  region,
  minted,
  size = 56,
}: {
  region: RegionId;
  minted: boolean;
  size?: number;
}) {
  return (
    // 小さなSVGなので、next/image を使わない
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/coins/coin-${region}-${minted ? "after" : "before"}.svg`}
      alt={minted ? "刻印ずみのコイン" : "まだ刻印していないコイン"}
      width={size}
      height={size}
    />
  );
}

// 刻印した瞬間のアニメーション。刻印前のコインが回って消え、刻印後のコインが跳ねて出る。
// 動きは app/globals.css の .coin-mint。「動きを減らす」設定の端末では、動かさずに切りかえる
const SPARKS = [0, 45, 90, 135, 180, 225, 270, 315];

export function CoinMint({
  region,
  minted,
  celebrate,
  size = 140,
}: {
  region: RegionId;
  minted: boolean;
  celebrate: boolean; // 今、刻印したとき（開きなおしたときは false）
  size?: number;
}) {
  if (!celebrate) return <CoinIcon region={region} minted={minted} size={size} />;
  return (
    <span className="coin-mint" style={{ width: size, height: size }}>
      <span className="coin-ring" aria-hidden="true" />
      {SPARKS.map((angle) => (
        <span
          key={angle}
          className="coin-spark"
          aria-hidden="true"
          style={{ "--a": `${angle}deg` } as React.CSSProperties}
        />
      ))}
      {/* eslint-disable @next/next/no-img-element */}
      <img
        className="coin-mint-before"
        src={`/coins/coin-${region}-before.svg`}
        alt=""
        width={size}
        height={size}
      />
      <img
        className="coin-mint-after"
        src={`/coins/coin-${region}-after.svg`}
        alt="刻印ずみのコイン"
        width={size}
        height={size}
      />
      {/* eslint-enable @next/next/no-img-element */}
    </span>
  );
}

export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="absolute inset-0 z-30 flex items-end justify-center bg-black/40"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85%] w-full max-w-lg flex-col rounded-t-[28px] bg-(--surface-card)"
      >
        <header className="flex items-center justify-between gap-3 border-b border-(--border-subtle) p-4">
          <h2 className="text-xl font-black">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="とじる"
            className="size-12 shrink-0 rounded-full border-2 border-(--border-subtle) text-xl font-bold"
          >
            ×
          </button>
        </header>
        <div className="space-y-4 overflow-y-auto p-4">{children}</div>
      </section>
    </div>
  );
}
