"use client";
// 災害ナビの画面（Figma の「災害時」と、設計書 6章）。
// 守ること：「避難しないで」とは出さない。警告文は常に出す。第1・第2候補と、選んだ理由を出す
import { useState } from "react";
import { CONDITION_LABELS, type Candidate, type Condition } from "@/lib/emergency";
import { directionLabel, formatDistance, walkMinutes, type LatLng } from "@/lib/geo";
import EmergencyMap from "./EmergencyMap";
import { FLOOD_LEGEND } from "./floodLayer";
import { KIND_STYLE } from "./kindStyle";

type Props = {
  position: LatLng | null;
  positionMessage: string | null; // 現在地が取れなかったときの理由
  candidates: Candidate[]; // 点数の小さい順
  conditions: Condition[];
  hasSamples: boolean;
  onToggle: (c: Condition) => void;
  onLocate: () => void;
  onPickStation: () => void;
  onSeedSamples: () => void;
  onExit: () => void;
};

const PEOPLE: Condition[] = ["wheelchair", "pet", "elderly"];

const buttonClass =
  "min-h-12 rounded-xl border-2 border-(--border-subtle) px-4 py-2 text-lg font-bold disabled:opacity-50";
const selectedClass = "border-(--brand-primary)! bg-(--brand-primary) text-(--brand-on-primary)";

const RANK = [
  {
    card: "border-(--guide-primary)",
    tag: "bg-(--guide-primary) text-(--guide-primary-ink)",
    text: "text-(--guide-primary)",
  },
  {
    card: "border-(--guide-secondary)",
    tag: "bg-(--guide-secondary) text-(--guide-secondary-ink)",
    text: "text-(--guide-secondary)",
  },
];

export default function EmergencyView(props: Props) {
  const { position, candidates, conditions } = props;
  const [focus, setFocus] = useState<LatLng | null>(null);
  const [showFlood, setShowFlood] = useState(false); // 最初は隠す（候補を見やすくするため）
  const fire = conditions.includes("fire");
  // Service Worker が働いているときだけ「保存済」と出す（開発中は出ない）
  const saved = typeof navigator !== "undefined" && !!navigator.serviceWorker?.controller;

  return (
    <div className="disaster fixed inset-0 z-[2000] flex flex-col overflow-y-auto md:overflow-hidden">
      <header className="flex items-center justify-between gap-3 p-3">
        <button type="button" onClick={props.onExit} className={buttonClass}>
          ‹ マップへ戻る
        </button>
        {saved && (
          <span className="text-base font-bold text-(--guide-primary)">オフライン保存済</span>
        )}
      </header>

      <div
        role="alert"
        className="mx-3 mb-2 rounded-xl border-l-8 border-(--brand-primary) bg-(--surface-elevated) p-3"
      >
        <span className="rounded-md bg-(--brand-primary) px-2 py-1 text-base font-bold text-(--brand-on-primary)">
          デモ・{fire ? "大規模な火事" : "地震"}
        </span>
        <p className="mt-1 text-base font-bold">
          落ち着いて行動しましょう。混んでいても、危険を感じたら近くの避難所へ迷わず向かってください。
        </p>
      </div>

      <div className="flex flex-col md:min-h-0 md:flex-1 md:flex-row">
        <div className="space-y-3 p-3 md:w-[380px] md:overflow-y-auto">
          <section>
            <h2 className="text-base font-bold text-(--ink-secondary)">
              災害の種類（1タップ切替）
            </h2>
            <div className="mt-1 grid grid-cols-2 gap-3">
              {[false, true].map((isFire) => (
                <button
                  key={String(isFire)}
                  type="button"
                  aria-pressed={fire === isFire}
                  onClick={() => fire !== isFire && props.onToggle("fire")}
                  className={`${buttonClass} ${fire === isFire ? selectedClass : ""}`}
                >
                  {isFire ? "大規模な火事" : "地震"}
                </button>
              ))}
            </div>
          </section>

          <section>
            <h2 className="text-base font-bold text-(--ink-secondary)">いっしょに避難する人</h2>
            <div className="mt-1 flex flex-wrap gap-3">
              {PEOPLE.map((c) => {
                const on = conditions.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={on}
                    onClick={() => props.onToggle(c)}
                    className={`${buttonClass} rounded-full! ${on ? selectedClass : ""}`}
                  >
                    {on ? "✔ " : ""}
                    {CONDITION_LABELS[c]}
                  </button>
                );
              })}
            </div>
          </section>

          <section>
            <button
              type="button"
              aria-pressed={showFlood}
              onClick={() => setShowFlood(!showFlood)}
              className={`${buttonClass} w-full ${showFlood ? selectedClass : ""}`}
            >
              {showFlood ? "✔ 浸水の想定を表示中" : "浸水の想定を表示"}
            </button>
            {showFlood && (
              <div className="mt-2 space-y-2 text-sm">
                <p className="font-bold">
                  洪水の「想定」です。今の浸水の状況ではありません。色がない場所も、安全とは限りません。
                </p>
                <ul className="flex flex-wrap gap-x-3 gap-y-1">
                  {FLOOD_LEGEND.map((l) => (
                    <li key={l.label} className="flex items-center gap-1">
                      {l.colors.map((color) => (
                        <span
                          key={color}
                          aria-hidden
                          className="inline-block size-4 border border-(--border-subtle)"
                          style={{ backgroundColor: color }}
                        />
                      ))}
                      {l.label}
                    </li>
                  ))}
                </ul>
                <p>
                  下水があふれる浸水（内水）は含みません。通信がないと、表示されないことがあります。
                </p>
                <p>出典：「ハザードマップポータルサイト」</p>
              </div>
            )}
          </section>

          {!position || candidates.length === 0 ? (
            <section className="space-y-3">
              <p className="text-xl font-bold" role="status">
                {props.positionMessage ?? "現在地を決めてください。"}
              </p>
              <button type="button" onClick={props.onLocate} className={`${buttonClass} w-full`}>
                現在地を表示
              </button>
              <button
                type="button"
                onClick={props.onPickStation}
                className={`${buttonClass} w-full`}
              >
                仮の現在地（新宿駅）
              </button>
            </section>
          ) : (
            candidates.slice(0, 2).map((c, i) => (
              <article
                key={c.shelter.id}
                className={`rounded-2xl border-2 bg-(--surface-elevated) p-4 ${RANK[i].card}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`rounded-lg px-3 py-1 text-base font-bold ${RANK[i].tag}`}>
                    第{i + 1}候補
                  </span>
                  <span className="text-base font-bold">
                    {directionLabel(position, c.shelter)}方向
                  </span>
                </div>
                <h3 className="mt-2 text-2xl font-black">{c.shelter.name}</h3>
                <p className={`text-xl font-black tabular-nums ${RANK[i].text}`}>
                  {formatDistance(c.meters)}・徒歩約{walkMinutes(c.meters)}分
                </p>
                <p className="text-base text-(--ink-secondary)">
                  {KIND_STYLE[c.shelter.kind].label}
                </p>
                <ul className="mt-2 list-disc pl-6 text-base">
                  {c.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => setFocus({ lat: c.shelter.lat, lng: c.shelter.lng })}
                  className={`${buttonClass} mt-3 w-full`}
                >
                  地図で見る
                </button>
                {/* 出発地は渡さない（このアプリから現在地を外に送らないため）。Googleマップ側の現在地が使われる */}
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${c.shelter.lat},${c.shelter.lng}&travelmode=walking`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${buttonClass} mt-3 flex w-full items-center justify-center`}
                >
                  Googleマップで道順を見る
                </a>
              </article>
            ))
          )}

          <div className="space-y-2 text-sm text-(--ink-secondary)">
            <p>距離はまっすぐ測った長さです。点線は方角の目安で、道順ではありません。</p>
            <p>Googleマップの道順には通信が必要です。道の安全は、周りを見て確かめてください。</p>
            <p>混雑・報告は、デモ用のサンプルです。</p>
            <p>出典：国土地理院「指定緊急避難場所・指定避難所データ」</p>
            <button
              type="button"
              onClick={props.onSeedSamples}
              disabled={props.hasSamples}
              className={buttonClass}
            >
              {props.hasSamples ? "サンプルの報告：入っています" : "デモ：サンプルの報告を入れる"}
            </button>
          </div>
        </div>

        {/* スマホでは上、横幅があるときは右に地図 */}
        <div className="order-first h-[24vh] shrink-0 md:order-none md:h-auto md:flex-1">
          <EmergencyMap
            position={position}
            candidates={candidates}
            focus={focus}
            showFlood={showFlood}
          />
        </div>
      </div>
    </div>
  );
}
