"use client";
// 選んだ避難所の画面：チェックイン、一言報告、集まった項目
import { useState } from "react";
import { checkinStatus, CHECKIN_RADIUS_M } from "@/lib/checkin";
import { formatDistance, type LatLng } from "@/lib/geo";
import type { StoredReport } from "@/lib/localStore";
import { ITEM_KEYS, summarize } from "@/lib/summary";
import type { Shelter } from "@/lib/shelters";
import { KIND_STYLE } from "./kindStyle";

type Props = {
  shelter: Shelter;
  position: LatLng | null;
  checkedInAt: string | undefined;
  reports: StoredReport[]; // この避難所の報告だけ
  onCheckin: () => void;
  onReport: (body: string) => StoredReport; // 保存した報告を返す
  onMoveHere: () => void; // デモ：避難所の前に、現在地を動かす
  onClose: () => void;
};

const MAX_LENGTH = 200; // 設計書 5.2

const buttonClass =
  "min-h-12 rounded-lg border border-gray-400 px-4 py-2 text-lg font-bold disabled:opacity-50";

export default function ShelterPanel(props: Props) {
  const { shelter, position, checkedInAt, reports } = props;
  const [body, setBody] = useState("");
  const [justSaved, setJustSaved] = useState<StoredReport | null>(null);

  const status = position ? checkinStatus(position, shelter) : null;
  const summary = summarize(reports);
  const hasSummary = ITEM_KEYS.some((k) => summary[k] !== undefined);
  const latest = [...reports].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (!text) return;
    setJustSaved(props.onReport(text));
    setBody("");
  }

  return (
    <section className="mt-4 rounded-lg border-2 border-gray-400 p-4" aria-labelledby="panel-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="panel-title" className="text-xl font-bold">
            {shelter.name}
          </h2>
          <p className="text-base">
            {KIND_STYLE[shelter.kind].label}
            {shelter.address && `・${shelter.address}`}
          </p>
        </div>
        <button type="button" onClick={props.onClose} className={buttonClass}>
          とじる
        </button>
      </div>

      {/* チェックイン */}
      <div className="mt-4">
        <h3 className="text-lg font-bold">チェックイン</h3>
        {checkedInAt ? (
          <p className="mt-1 text-lg">
            ✔ スタンプをもらいました（{new Date(checkedInAt).toLocaleString("ja-JP")}）
          </p>
        ) : (
          <>
            <p className="mt-1 text-base">
              {status
                ? status.ok
                  ? `ここから約${formatDistance(status.meters)}（直線）。チェックインできます。`
                  : `ここから約${formatDistance(status.meters)}（直線）。あと${formatDistance(
                      status.meters - CHECKIN_RADIUS_M,
                    )}ほど近づくと、チェックインできます（${CHECKIN_RADIUS_M}m以内）。`
                : "現在地を決めると、チェックインできるかを調べます。"}
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={props.onCheckin}
                disabled={!status?.ok}
                className={buttonClass}
              >
                チェックインしてスタンプをもらう
              </button>
              <button type="button" onClick={props.onMoveHere} className={buttonClass}>
                デモ：この避難所の前に移動
              </button>
            </div>
          </>
        )}
      </div>

      {/* 一言報告：チェックインしたあとだけ */}
      {checkedInAt && (
        <form className="mt-4" onSubmit={submit}>
          <label htmlFor="report-body" className="text-lg font-bold">
            気づいたことを一言
          </label>
          <textarea
            id="report-body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={MAX_LENGTH}
            rows={3}
            placeholder="例：入口に階段が3段あって、車いすはきつい"
            className="mt-1 w-full rounded-lg border border-gray-400 p-3 text-lg"
          />
          <div className="mt-2 flex items-center gap-3">
            <button type="submit" disabled={!body.trim()} className={buttonClass}>
              報告する
            </button>
            <span className="text-base">
              {body.length}/{MAX_LENGTH}文字
            </span>
          </div>
          {justSaved && (
            <p className="mt-2 text-base" role="status">
              報告を受け取りました。整理した項目（簡易ルール）：
              {Object.keys(justSaved.items).length === 0
                ? "項目は見つかりませんでした"
                : ITEM_KEYS.filter((k) => justSaved.items[k] !== undefined)
                    .map((k) => `${k}：${justSaved.items[k]}`)
                    .join("、")}
            </p>
          )}
        </form>
      )}

      {/* 集まった項目 */}
      <div className="mt-4">
        <h3 className="text-lg font-bold">集まった情報</h3>
        {hasSummary ? (
          <ul className="mt-1 flex flex-wrap gap-2">
            {ITEM_KEYS.filter((k) => summary[k] !== undefined).map((k) => (
              <li key={k} className="rounded-full border border-gray-400 px-3 py-1 text-base">
                {k}：<strong>{summary[k]}</strong>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-base">まだ報告がありません。</p>
        )}
        {latest.length > 0 && (
          <ul className="mt-2 list-disc space-y-1 pl-6 text-base">
            {latest.map((r) => (
              <li key={r.id}>
                {r.body}
                {r.isSample && "（サンプル）"}
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="mt-4 text-sm">
        デモ用：チェックインと報告は、この端末の中にだけ保存します。位置情報は保存しません。
      </p>
    </section>
  );
}
