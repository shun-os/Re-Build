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

type IconName =
  "wheelchair" | "pet" | "elderly" | "check" | "offline" | "compass" | "waves" | "external";

// 災害ナビで使うシンプルなSVGアイコン（色だけに頼らず形でも分かるようにする）
function NavIcon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {name === "wheelchair" && (
        <>
          <circle cx="11" cy="4.5" r="1.8" />
          <path d="M11 8v5h5l2 5" />
          <circle cx="10" cy="16.5" r="4.5" />
        </>
      )}
      {name === "pet" && (
        <>
          <circle cx="7.5" cy="9" r="1.7" />
          <circle cx="12" cy="7" r="1.7" />
          <circle cx="16.5" cy="9" r="1.7" />
          <path d="M12 12c-3 0-5 2.2-5 4.4 0 1.4 1.1 2.4 2.5 2.4 1 0 1.7-.4 2.5-.4s1.5.4 2.5.4c1.4 0 2.5-1 2.5-2.4C17 14.2 15 12 12 12z" />
        </>
      )}
      {name === "elderly" && (
        <path d="M12 20.5s-7-4.5-9-8.8A5.2 5.2 0 0 1 12 6.6a5.2 5.2 0 0 1 9 5.1c-2 4.3-9 8.8-9 8.8z" />
      )}
      {name === "check" && <polyline points="20 6 9 17 4 12" />}
      {name === "offline" && (
        <>
          <path d="M20 16.5A4.5 4.5 0 0 0 18 8h-1.3A7 7 0 1 0 4 14.5" />
          <polyline points="9 15 11.5 17.5 16 13" />
        </>
      )}
      {name === "compass" && <polygon points="12 2 19 21 12 17 5 21 12 2" />}
      {name === "waves" && (
        <>
          <path d="M2 10c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0" />
          <path d="M2 16c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0" />
        </>
      )}
      {name === "external" && (
        <>
          <path d="M14 4h6v6" />
          <path d="M10 14L20 4" />
          <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
        </>
      )}
    </svg>
  );
}

const PEOPLE: ("wheelchair" | "pet" | "elderly")[] = ["wheelchair", "pet", "elderly"];

// ボタンの強弱を役割ごとに分ける（枠線だらけになるのを防ぐ）
const chipClass =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-(--border-subtle) bg-(--surface-card) px-3.5 py-2 text-base font-bold text-(--ink-primary) transition active:scale-[0.98] disabled:opacity-50";
const selectedClass =
  "border-(--brand-primary)! bg-(--brand-primary)! text-(--brand-on-primary)! font-black";

const RANK = [
  {
    card: "border-(--guide-primary)",
    tag: "bg-(--guide-primary) text-(--guide-primary-ink)",
    text: "text-(--guide-primary)",
    mapButton:
      "border-(--guide-primary) bg-(--guide-primary) text-(--guide-primary-ink) font-black",
  },
  {
    card: "border-(--guide-secondary)",
    tag: "bg-(--guide-secondary) text-(--guide-secondary-ink)",
    text: "text-(--guide-secondary)",
    mapButton: "border-(--guide-secondary) bg-(--surface-card) text-(--guide-secondary) font-black",
  },
];

// 選んだ理由の内容に合わせて、視覚的な印（▲／▼／・）と色を返す
function reasonStyle(reason: string): { mark: string; className: string } {
  if (reason.includes("順位が上がる")) {
    return { mark: "▲", className: "font-bold text-[#6ee7b7]" };
  }
  if (reason.includes("順位が下がる")) {
    return { mark: "▼", className: "font-bold text-[#fda4af]" };
  }
  if (reason.includes("まだ確かな情報なし")) {
    return { mark: "・", className: "text-(--ink-secondary)" };
  }
  return { mark: "・", className: "text-(--ink-primary)" };
}

export default function EmergencyView(props: Props) {
  const { position, candidates, conditions } = props;
  const [focus, setFocus] = useState<LatLng | null>(null);
  const [showFlood, setShowFlood] = useState(false); // 最初は隠す（候補を見やすくするため）
  const fire = conditions.includes("fire");
  // Service Worker が働いているときだけ「保存済」と出す（開発中は出ない）
  const saved = typeof navigator !== "undefined" && !!navigator.serviceWorker?.controller;

  return (
    <div className="disaster fixed inset-0 z-[2000] flex flex-col overflow-y-auto md:overflow-hidden">
      {/* 上部バー：戻るボタンとオフライン状態をスリムに配置 */}
      <header className="flex items-center justify-between gap-2 px-3 pt-3 pb-2">
        <button
          type="button"
          onClick={props.onExit}
          className="inline-flex min-h-11 items-center gap-1 rounded-full border border-(--border-subtle) bg-(--surface-card) px-4 text-sm font-black text-(--ink-primary) transition active:scale-[0.98]"
        >
          ‹ マップへ戻る
        </button>
        {saved && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#173c32] px-3 py-1.5 text-sm font-black text-[#6ee7b7]">
            <NavIcon name="offline" size={14} />
            オフライン保存済
          </span>
        )}
      </header>

      {/* 常時表示の安全メッセージ：バッジと文を横並びにして縦スペースを節約 */}
      <div
        role="alert"
        className="mx-3 mb-2 flex items-start gap-2.5 rounded-xl border border-(--border-subtle) border-l-4 border-l-(--brand-primary) bg-(--surface-card) px-3 py-2.5"
      >
        <span className="mt-0.5 shrink-0 rounded-md bg-(--brand-primary) px-2 py-0.5 text-sm font-black text-(--brand-on-primary)">
          デモ・{fire ? "大規模な火事" : "地震"}
        </span>
        <p className="text-sm leading-snug font-bold text-(--ink-primary)">
          落ち着いて行動しましょう。混んでいても、危険を感じたら近くの避難所へ迷わず向かってください。
        </p>
      </div>

      <div className="flex flex-col md:min-h-0 md:flex-1 md:flex-row">
        <div className="space-y-4 p-3 md:w-[400px] md:overflow-y-auto">
          {/* 操作エリア（条件と浸水想定をひとつの落ち着いたまとまりに） */}
          <div className="space-y-3 rounded-2xl border border-(--border-subtle)/70 bg-(--surface-card)/50 p-3">
            <section>
              <h2 className="text-sm font-bold text-(--ink-secondary)">
                災害の種類（1タップ切替）
              </h2>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {[false, true].map((isFire) => (
                  <button
                    key={String(isFire)}
                    type="button"
                    aria-pressed={fire === isFire}
                    onClick={() => fire !== isFire && props.onToggle("fire")}
                    className={`${chipClass} ${fire === isFire ? selectedClass : ""}`}
                  >
                    {isFire ? "大規模な火事" : "地震"}
                  </button>
                ))}
              </div>
            </section>

            <section>
              <h2 className="text-sm font-bold text-(--ink-secondary)">いっしょに避難する人</h2>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {PEOPLE.map((c) => {
                  const on = conditions.includes(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={on}
                      onClick={() => props.onToggle(c)}
                      className={`${chipClass} rounded-full! text-sm ${on ? selectedClass : ""}`}
                    >
                      <NavIcon name={on ? "check" : c} size={15} />
                      {CONDITION_LABELS[c]}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="border-t border-(--border-subtle)/60 pt-2.5">
              <button
                type="button"
                aria-pressed={showFlood}
                onClick={() => setShowFlood(!showFlood)}
                className={`${chipClass} w-full text-sm ${showFlood ? selectedClass : ""}`}
              >
                <NavIcon name={showFlood ? "check" : "waves"} size={16} />
                {showFlood ? "浸水の想定を表示中" : "浸水の想定を表示"}
              </button>
              {showFlood && (
                <div className="mt-2 space-y-2 rounded-xl border border-(--border-subtle) bg-(--surface-base) p-3 text-base leading-relaxed text-(--ink-secondary)">
                  <p className="font-bold text-(--ink-primary)">
                    洪水の「想定」です。今の浸水の状況ではありません。色がない場所も、安全とは限りません。
                  </p>
                  <ul className="flex flex-wrap gap-x-3 gap-y-1 text-(--ink-primary)">
                    {FLOOD_LEGEND.map((l) => (
                      <li key={l.label} className="flex items-center gap-1">
                        {l.colors.map((color) => (
                          <span
                            key={color}
                            aria-hidden
                            className="inline-block size-3.5 border border-(--border-subtle)"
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
          </div>

          {/* ここから下が一番大事な「避難先の候補」 */}
          {!position || candidates.length === 0 ? (
            <section className="space-y-2.5 rounded-2xl border border-(--border-subtle) bg-(--surface-card) p-4">
              <p className="text-lg font-bold" role="status">
                {props.positionMessage ?? "現在地を決めてください。"}
              </p>
              <button type="button" onClick={props.onLocate} className={`${chipClass} w-full`}>
                現在地を表示
              </button>
              <button type="button" onClick={props.onPickStation} className={`${chipClass} w-full`}>
                仮の現在地（新宿駅）
              </button>
            </section>
          ) : (
            <section className="space-y-3" aria-label="避難先の候補">
              <h2 className="px-1 text-sm font-black text-(--ink-secondary)">避難先の候補</h2>
              {candidates.slice(0, 2).map((c, i) => (
                <article
                  key={c.shelter.id}
                  className={`rounded-2xl border-2 bg-(--surface-elevated) p-4 shadow-[0_6px_20px_rgba(15,23,42,0.3)] ${RANK[i].card}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-lg px-2.5 py-0.5 text-sm font-black ${RANK[i].tag}`}
                      >
                        第{i + 1}候補
                      </span>
                      <span className="text-sm font-bold text-(--ink-secondary)">
                        {KIND_STYLE[c.shelter.kind].label}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-sm font-bold text-(--ink-secondary)">
                      <NavIcon name="compass" size={14} />
                      {directionLabel(position, c.shelter)}方向
                    </span>
                  </div>

                  <h3 className="mt-2 text-xl leading-snug font-black text-(--ink-primary)">
                    {c.shelter.name}
                  </h3>
                  <p className={`mt-0.5 text-lg font-black tabular-nums ${RANK[i].text}`}>
                    約{formatDistance(c.meters)}（直線）・徒歩約{walkMinutes(c.meters)}分
                  </p>

                  {/* 選んだ理由：順位UP（▲緑）・順位DOWN（▼注意色）が一目で分かる枠 */}
                  <ul className="mt-2.5 space-y-1 rounded-xl bg-(--surface-card)/80 p-2.5 text-base leading-snug">
                    {c.reasons.map((r) => {
                      const s = reasonStyle(r);
                      return (
                        <li key={r} className={`flex items-start gap-1.5 ${s.className}`}>
                          <span aria-hidden="true" className="shrink-0">
                            {s.mark}
                          </span>
                          <span>{r}</span>
                        </li>
                      );
                    })}
                  </ul>

                  {/* 2つのアクションボタンを横並び2列にしてカードの高さをスリム化 */}
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFocus({ lat: c.shelter.lat, lng: c.shelter.lng })}
                      className={`inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm transition active:scale-[0.98] ${RANK[i].mapButton}`}
                    >
                      <NavIcon name="compass" size={15} />
                      地図で見る
                    </button>
                    {/* 出発地は渡さない（このアプリから現在地を外に送らないため）。Googleマップ側の現在地が使われる */}
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${c.shelter.lat},${c.shelter.lng}&travelmode=walking`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-(--border-subtle) bg-(--surface-card) px-3 text-sm font-bold text-(--ink-primary) transition active:scale-[0.98]"
                    >
                      <NavIcon name="external" size={15} />
                      Googleマップ
                    </a>
                  </div>
                </article>
              ))}
            </section>
          )}

          {/* 注記とデモ用ボタン：静かなフッター枠にまとめて主役（候補カード）の邪魔をしない */}
          <div className="space-y-2 rounded-2xl border border-(--border-subtle)/60 bg-(--surface-card)/50 p-3 text-base leading-relaxed text-(--ink-secondary)">
            <p>距離はまっすぐ測った長さです。点線は方角の目安で、道順ではありません。</p>
            <p>Googleマップの道順には通信が必要です。道の安全は、周りを見て確かめてください。</p>
            <p>混雑・報告は、デモ用のサンプルです。</p>
            <p>出典：国土地理院「指定緊急避難場所・指定避難所データ」</p>
            <button
              type="button"
              onClick={props.onSeedSamples}
              disabled={props.hasSamples}
              className="mt-1 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-(--border-subtle) bg-(--surface-card) px-3 text-sm font-bold text-(--ink-primary) transition active:scale-[0.98] disabled:opacity-50"
            >
              {props.hasSamples ? "サンプルの報告：入っています" : "デモ：サンプルの報告を入れる"}
            </button>
          </div>
        </div>

        {/* スマホでは上に大きく表示（第1・第2候補や浸水想定を見やすく）、横幅があるときは右に地図 */}
        <div className="order-first h-[36vh] min-h-[260px] shrink-0 border-b border-(--border-subtle) md:order-none md:h-auto md:flex-1 md:border-b-0 md:border-l">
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
