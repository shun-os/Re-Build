"use client";
// 今日のまち歩き：3つのテーマから目的地を1件出し、下に今週のおさんぽを出す
import { useState } from "react";
import { directionLabel, formatDistance, walkMinutes, type LatLng } from "@/lib/geo";
import type { ReportItems } from "@/lib/parseReport";
import type { Region } from "@/lib/regions";
import type { Shelter } from "@/lib/shelters";
import { ITEM_KEYS } from "@/lib/summary";
import { pickTarget, THEMES, type ThemeId } from "@/lib/walk";
import { CoinIcon, primaryButton, Sheet } from "./ui";

type Props = {
  position: LatLng | null;
  shelters: Shelter[];
  regions: Record<string, Region>;
  checkins: Record<string, string>;
  itemsById: Record<string, ReportItems>;
  areaName: string | null; // いまいるエリア
  areaRest: number; // いまいるエリアの、未刻印の数
  weekly: { label: string; count: number; goal: number }[];
  onGoal: (s: Shelter) => void;
  onClose: () => void;
};

export default function WalkSheet(p: Props) {
  const [theme, setTheme] = useState<ThemeId>("near");
  const current = THEMES.find((t) => t.id === theme)!;
  const target = p.position ? pickTarget(theme, { ...p, position: p.position }) : undefined;
  const items = target ? (p.itemsById[target.id] ?? {}) : {};
  const keys = ITEM_KEYS.filter((k) => items[k] !== undefined);

  return (
    <Sheet title="今日のまち歩き" onClose={p.onClose}>
      <div className="grid grid-cols-3 gap-1 rounded-2xl border border-(--border-subtle) p-1">
        {THEMES.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={theme === t.id}
            onClick={() => setTheme(t.id)}
            className={`min-h-12 rounded-xl px-1 text-sm font-black ${theme === t.id ? "bg-(--brand-primary) text-white" : ""}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {!p.position ? (
        <p className="text-lg">右下の丸いボタンで現在地を決めると、今日の目的地が出ます。</p>
      ) : !target ? (
        <p className="text-lg">
          このテーマの目的地は、もうありません。ほかのテーマを選んでください。
        </p>
      ) : (
        <div className="space-y-2 rounded-2xl border-2 border-[#db2777] bg-[#fdf2f8] p-4">
          <p className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-[#831843]">
            <span className="rounded-full border border-[#db2777] px-3 py-1">
              {p.regions[target.id].full}
            </span>
            <span>
              {directionLabel(p.position, target)}へ 直線{formatDistance(target.meters)}（徒歩約
              {walkMinutes(target.meters)}分）
            </span>
          </p>
          <div className="flex items-center gap-3">
            <CoinIcon region={p.regions[target.id].id} minted={!!p.checkins[target.id]} size={72} />
            <div>
              <p className="text-sm font-bold text-[#db2777]">{p.regions[target.id].coin}</p>
              <p className="text-xl font-black">{target.name}</p>
              <p className="text-sm text-(--ink-secondary)">{current.note}</p>
            </div>
          </div>
          <p className="text-sm font-bold">
            {keys.length === 0
              ? "まだ報告がありません"
              : keys.map((k) => `${k}：${items[k]}`).join("、")}
          </p>
          <button type="button" className={primaryButton} onClick={() => p.onGoal(target)}>
            ここを目指してマップへ
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-(--border-subtle) p-3">
        <p className="flex justify-between gap-2 text-sm font-bold text-(--ink-secondary)">
          <span>今週のおさんぽ</span>
          {p.areaName && (
            <span className="text-(--brand-primary-depth)">
              {p.areaName} あと{p.areaRest}か所
            </span>
          )}
        </p>
        <ul className="mt-2 space-y-2">
          {p.weekly.map((m) => (
            <li
              key={m.label}
              className="flex items-center justify-between gap-2 rounded-2xl border border-(--border-subtle) bg-(--surface-base) p-3 text-base font-bold"
            >
              <span>
                {m.count >= m.goal ? "✔ " : "○ "}
                {m.label}
              </span>
              <span className="shrink-0 tabular-nums">
                {Math.min(m.count, m.goal)} / {m.goal}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}
