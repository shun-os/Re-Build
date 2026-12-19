"use client";
// 下のタブで開く4つのシート：まち歩き／コイン帳／ちかく／せってい
import { CONDITION_LABELS, type Condition } from "@/lib/emergency";
import { directionLabel, formatDistance, walkMinutes, type LatLng } from "@/lib/geo";
import { nearestShelters } from "@/lib/nearest";
import { REGIONS, type Region, type RegionId } from "@/lib/regions";
import type { Shelter } from "@/lib/shelters";
import { CoinIcon, Sheet, subButton } from "./ui";

type Common = {
  shelters: Shelter[];
  regions: Record<string, Region>;
  checkins: Record<string, string>;
  position: LatLng | null;
  onSelect: (s: Shelter) => void;
  onClose: () => void;
};

// 住所から「渋谷区」などの区名を取り出す（新宿区外の避難所カードで表示する用）
function wardName(address: string): string {
  return address.match(/東京都([^区]+区)/)?.[1] ?? "新宿区外";
}

// 新宿区外（コイン対象外）の避難所に出す、コインと同じ大きさ（56px）の丸アイコン
function OutsideWardBadge({ checkedIn }: { checkedIn: boolean }) {
  return (
    <span
      role="img"
      aria-label={checkedIn ? "チェックイン済みの避難所（コイン対象外）" : "コイン対象外の避難所"}
      className={`relative flex size-14 shrink-0 items-center justify-center rounded-full border-2 border-dashed ${
        checkedIn
          ? "border-(--brand-primary) bg-(--brand-soft) text-(--brand-primary-depth)"
          : "border-[#cbd5ce] bg-[#eef2ef] text-(--ink-secondary)"
      }`}
    >
      {/* 避難所（建物）のシンプルなアイコン */}
      <svg
        width="26"
        height="26"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="4" y="4" width="16" height="17" rx="2" />
        <path d="M9 9h1M14 9h1M9 13h1M14 13h1M10 21v-4h4v4" />
      </svg>
      {checkedIn && (
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -bottom-0.5 flex size-5 items-center justify-center rounded-full bg-(--brand-primary) text-xs font-black text-white"
        >
          ✓
        </span>
      )}
    </span>
  );
}

function Card({ s, note, area, c }: { s: Shelter; note: string; area?: string; c: Common }) {
  const region = c.regions[s.id];
  const checkedIn = !!c.checkins[s.id];
  return (
    <li>
      <button
        type="button"
        onClick={() => c.onSelect(s)}
        className="flex h-full w-full flex-col items-center gap-1.5 rounded-2xl border border-(--border-subtle) bg-(--surface-base) p-3.5 text-center shadow-[0_2px_8px_rgba(15,31,23,0.05)] transition active:scale-[0.98]"
      >
        {region ? (
          <CoinIcon region={region.id} minted={checkedIn} />
        ) : (
          <OutsideWardBadge checkedIn={checkedIn} />
        )}
        <span className="text-base leading-snug font-black">{s.name}</span>
        {area && <span className="text-sm font-bold text-(--ink-secondary)">{area}</span>}
        {note && (
          <span className="mt-auto pt-0.5 text-sm font-black text-(--brand-primary-depth) tabular-nums">
            {note}
          </span>
        )}
      </button>
    </li>
  );
}

export function NearSheet(c: Common) {
  const list = c.position ? nearestShelters(c.position, c.shelters, 8) : [];
  return (
    <Sheet title="ちかくの避難所" onClose={c.onClose}>
      {c.position ? (
        <p className="text-sm font-bold text-(--ink-secondary)">
          タップすると避難所の詳細や目的地設定を開きます。
        </p>
      ) : (
        <p className="text-lg">右下の丸いボタンで、現在地を決めてください。</p>
      )}
      <ul className="grid grid-cols-2 gap-3">
        {list.map((s) => (
          <Card
            key={s.id}
            s={s}
            c={c}
            area={c.regions[s.id] ? c.regions[s.id].label : wardName(s.address)}
            note={`${directionLabel(c.position!, s)}・${formatDistance(s.meters)}（直線）`}
          />
        ))}
      </ul>
    </Sheet>
  );
}

export function CoinSheet(c: Common) {
  const minted = c.shelters.filter((s) => c.checkins[s.id]);
  const done = new Set(minted.map((s) => c.regions[s.id].id));
  const here = c.position ? c.regions[nearestShelters(c.position, c.shelters, 1)[0].id].id : null;
  // いまいるエリアを先頭に出す
  const ordered = [...REGIONS].sort((a, b) => Number(b.id === here) - Number(a.id === here));
  return (
    <Sheet title="ご当地防災コイン帳" onClose={c.onClose}>
      <div className="rounded-2xl border-2 border-[#e4c992] bg-[#fffbf2] p-3">
        <p className="flex justify-between text-lg font-black">
          <span>エリア制覇：{done.size} / 7</span>
          <span className="text-(--brand-primary-depth)">
            刻印済 {minted.length} / {c.shelters.length}
          </span>
        </p>
        <ul className="mt-2 grid grid-cols-4 gap-2 text-center">
          {REGIONS.map((r) => (
            <li key={r.id} className="flex flex-col items-center text-sm font-bold">
              <CoinIcon region={r.id} minted={done.has(r.id)} size={52} />
              {r.label}
            </li>
          ))}
        </ul>
      </div>
      {ordered.map((r) => {
        const list = c.shelters.filter((s) => c.regions[s.id].id === r.id);
        const got = list.filter((s) => c.checkins[s.id]).length;
        return (
          <details
            key={r.id}
            open={r.id === here}
            className="rounded-2xl border border-(--border-subtle) p-3"
          >
            <summary className="min-h-11 cursor-pointer text-lg font-black">
              {r.full}
              {r.id === here && "（いまここ）"}　{got} / {list.length}
            </summary>
            <p className="mb-2 text-sm text-(--ink-secondary)">{r.coin}</p>
            <ul className="grid grid-cols-2 gap-3">
              {list.map((s) => (
                <Card
                  key={s.id}
                  s={s}
                  c={c}
                  note={
                    c.position
                      ? `徒歩約${walkMinutes(nearestShelters(c.position, [s], 1)[0].meters)}分`
                      : ""
                  }
                />
              ))}
            </ul>
          </details>
        );
      })}
    </Sheet>
  );
}

type SettingsProps = {
  conditions: Condition[];
  tapMode: boolean;
  onToggle: (c: Condition) => void;
  onTapMode: (on: boolean) => void;
  onRegion: (id: RegionId) => void;
  onStation: () => void;
  onGps: () => void;
  onReset: () => void;
  onNewAccount?: () => void; // テスト用。出すときだけ渡す
  onTitle: () => void;
  onClose: () => void;
};

const PREPARE: [Condition, string][] = [
  ["wheelchair", "車いすを使う人がいる"],
  ["pet", "ペットといっしょに避難する"],
  ["elderly", "高齢の家族がいる"],
];

export function SettingsSheet(p: SettingsProps) {
  return (
    <Sheet title="せってい・備え" onClose={p.onClose}>
      <h3 className="text-base font-black">わたしの備え（災害ナビに自動反映）</h3>
      {PREPARE.map(([key, label]) => (
        <label
          key={key}
          className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-(--border-subtle) p-3 text-lg font-bold"
        >
          {label}
          <input
            type="checkbox"
            role="switch"
            aria-label={CONDITION_LABELS[key]}
            checked={p.conditions.includes(key)}
            onChange={() => p.onToggle(key)}
            className="size-7 accent-(--brand-primary)"
          />
        </label>
      ))}

      <h3 className="text-base font-black">試遊・デモ用メニュー</h3>
      <div className="flex flex-wrap gap-2">
        {[
          { label: "新宿駅", run: p.onStation },
          ...REGIONS.map((r) => ({ label: r.label, run: () => p.onRegion(r.id) })),
          { label: "実際のGPSを使う", run: p.onGps },
        ].map((b) => (
          <button
            key={b.label}
            type="button"
            onClick={b.run}
            className="min-h-12 rounded-full border border-(--border-subtle) bg-(--surface-base) px-4 text-base font-bold"
          >
            {b.label}
          </button>
        ))}
      </div>
      <label className="flex min-h-12 items-center gap-3 text-base font-bold">
        <input
          type="checkbox"
          checked={p.tapMode}
          onChange={(e) => p.onTapMode(e.target.checked)}
          className="size-6"
        />
        地図をタップして現在地を決める
      </label>
      <button type="button" className={subButton} onClick={p.onTitle}>
        タイトル画面をもう一度見る
      </button>
      {p.onNewAccount && (
        <div className="rounded-2xl border-2 border-dashed border-(--border-subtle) p-3">
          <p className="text-sm font-black">テスト用</p>
          <p className="text-sm">
            別の人として報告を送れるようにします（多数決の確認用）。前の報告は、ほかの人の報告になります。
          </p>
          <button type="button" className={`${subButton} mt-2`} onClick={p.onNewAccount}>
            新しい匿名アカウントにする
          </button>
        </div>
      )}
      <button type="button" className={`${subButton} text-[#c8281d]`} onClick={p.onReset}>
        コイン・報告データを初期化する
      </button>

      <div className="rounded-2xl border border-(--border-subtle) p-3 text-sm">
        <p className="font-black">出典・プライバシー</p>
        <p>
          地図・避難所データ：国土地理院「地理院タイル（淡色地図）」「指定緊急避難場所・指定避難所データ」（新宿区と、となりの7区の指定避難所。受け入れる人が決まっている施設は除きます）。最新でない場合や、載っていない場合があります。詳しくは各区に確認してください。デモのサンプル報告を含みます。位置情報は端末の中だけで使い、送信も保存もしません。
        </p>
      </div>
    </Sheet>
  );
}
