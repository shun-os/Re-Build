"use client";
// 下のタブで開く4つのシート：まち歩き／コイン帳／ちかく／せってい
import { CONDITION_LABELS, type Condition } from "@/lib/emergency";
import { directionLabel, formatDistance, walkMinutes, type LatLng } from "@/lib/geo";
import { nearestShelters } from "@/lib/nearest";
import { REGIONS, type Region, type RegionId } from "@/lib/regions";
import type { Shelter } from "@/lib/shelters";
import { CoinIcon, primaryButton, Sheet, subButton } from "./ui";

type Common = {
  shelters: Shelter[];
  regions: Record<string, Region>;
  checkins: Record<string, string>;
  position: LatLng | null;
  onSelect: (s: Shelter) => void;
  onClose: () => void;
};

function Card({ s, note, c }: { s: Shelter; note: string; c: Common }) {
  return (
    <li>
      <button
        type="button"
        onClick={() => c.onSelect(s)}
        className="flex h-full w-full flex-col items-center gap-1 rounded-2xl border border-(--border-subtle) bg-(--surface-base) p-3 text-center"
      >
        <CoinIcon region={c.regions[s.id].id} minted={!!c.checkins[s.id]} />
        <span className="text-base font-black">{s.name}</span>
        <span className="text-sm font-bold text-(--ink-secondary)">{note}</span>
      </button>
    </li>
  );
}

export function NearSheet(c: Common) {
  const list = c.position ? nearestShelters(c.position, c.shelters, 8) : [];
  return (
    <Sheet title="ちかくの避難所" onClose={c.onClose}>
      {!c.position && <p className="text-lg">右下の丸いボタンで、現在地を決めてください。</p>}
      <ul className="grid grid-cols-2 gap-3">
        {list.map((s) => (
          <Card
            key={s.id}
            s={s}
            c={c}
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

type WalkProps = Common & {
  hasReport: boolean;
  hasConditions: boolean;
  onGoal: (s: Shelter) => void;
};

export function WalkSheet(c: WalkProps) {
  // 今日の目的地：まだ刻印していない、いちばん近い避難所
  const rest = c.shelters.filter((s) => !c.checkins[s.id]);
  const target = c.position ? nearestShelters(c.position, rest, 1)[0] : undefined;
  const areas = new Set(Object.keys(c.checkins).map((id) => c.regions[id]?.id)).size;
  const missions = [
    { label: "避難所でご当地コインを刻印する", done: Object.keys(c.checkins).length > 0 },
    { label: "気づいた使いやすさをひとこと報告する", done: c.hasReport },
    { label: "2つのエリアのコインを集める", done: areas >= 2 },
    { label: "わたしの備え（車いす等）を確認する", done: c.hasConditions },
  ];
  return (
    <Sheet title="今日のまち歩き" onClose={c.onClose}>
      {target && c.position ? (
        <div className="space-y-2 rounded-2xl border-2 border-[#db2777] bg-[#fdf2f8] p-4">
          <p className="font-bold text-[#831843]">
            {directionLabel(c.position, target)}へ 徒歩約{walkMinutes(target.meters)}分（
            {formatDistance(target.meters)}）
          </p>
          <div className="flex items-center gap-3">
            <CoinIcon region={c.regions[target.id].id} minted={false} size={72} />
            <p className="text-xl font-black">{target.name}</p>
          </div>
          <button type="button" className={primaryButton} onClick={() => c.onGoal(target)}>
            ここを目指してマップへ
          </button>
        </div>
      ) : (
        <p className="text-lg">右下の丸いボタンで現在地を決めると、今日の目的地が出ます。</p>
      )}
      <h3 className="text-base font-black text-(--ink-secondary)">事前防災チャレンジ</h3>
      <ul className="space-y-2">
        {missions.map((m) => (
          <li
            key={m.label}
            className="rounded-2xl border border-(--border-subtle) bg-(--surface-base) p-3 text-base font-bold"
          >
            {m.done ? "✔ " : "○ "}
            {m.label}
          </li>
        ))}
      </ul>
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
      <button type="button" className={`${subButton} text-[#c8281d]`} onClick={p.onReset}>
        コイン・報告データを初期化する
      </button>

      <div className="rounded-2xl border border-(--border-subtle) p-3 text-sm">
        <p className="font-black">出典・プライバシー</p>
        <p>
          地図・避難所データ：国土地理院「地理院タイル（淡色地図）」「指定緊急避難場所・指定避難所データ」（新宿区周辺の試作用の抜粋。位置がずれている可能性があります）。デモのサンプル報告を含みます。位置情報は端末の中だけで使い、送信も保存もしません。
        </p>
      </div>
    </Sheet>
  );
}
