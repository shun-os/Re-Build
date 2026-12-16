"use client";
// 災害モードの画面（設計書 6章・企画書「災害時（避難ナビ）」）。
// 守ること：「避難しないで」とは出さない。警告文は常に出す。第1・第2候補と、選んだ理由を出す
import { formatDistance, walkMinutes, type LatLng } from "@/lib/geo";
import { CONDITION_LABELS, type Candidate, type Condition } from "@/lib/emergency";
import type { Shelter } from "@/lib/shelters";
import { KIND_STYLE } from "./kindStyle";

type Props = {
  position: LatLng | null;
  candidates: Candidate[]; // 点数の小さい順（全部）
  conditions: Condition[];
  hasSamples: boolean;
  onToggle: (c: Condition) => void;
  onShow: (s: Shelter) => void; // 地図でその避難所を見る
  onSeedSamples: () => void;
  onExit: () => void;
};

const CONDITIONS = Object.keys(CONDITION_LABELS) as Condition[];

const buttonClass =
  "min-h-12 rounded-lg border-2 border-gray-500 px-4 py-2 text-xl font-bold disabled:opacity-50";

export default function EmergencyView(props: Props) {
  const { position, candidates, conditions } = props;
  const [first, second] = candidates;

  return (
    <section className="mt-4" aria-labelledby="emergency-title">
      <h2 id="emergency-title" className="text-2xl font-bold">
        あなたの条件
      </h2>
      <div className="mt-2 flex flex-wrap gap-3">
        {CONDITIONS.map((c) => {
          const on = conditions.includes(c);
          return (
            <button
              key={c}
              type="button"
              aria-pressed={on}
              onClick={() => props.onToggle(c)}
              className={`${buttonClass} ${on ? "border-blue-700! bg-blue-700 text-white" : "bg-white text-black"}`}
            >
              {on ? "✔ " : ""}
              {CONDITION_LABELS[c]}
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-base">
        選ぶと、順位が変わります。選ばなくても、近い順で候補を出します。
      </p>

      {!position || !first ? (
        <p className="mt-4 text-xl font-bold" role="status">
          現在地を決めてください（上の「現在地を表示」か「仮の現在地」）。
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          {[first, second].map(
            (c, i) =>
              c && (
                <article key={c.shelter.id} className="rounded-lg border-2 border-gray-700 p-4">
                  <p className="text-lg font-bold">{i === 0 ? "第1候補" : "第2候補"}</p>
                  <h3 className="text-2xl font-bold">{c.shelter.name}</h3>
                  <p className="text-xl">
                    {KIND_STYLE[c.shelter.kind].label}・約{formatDistance(c.meters)}（直線）・徒歩
                    {walkMinutes(c.meters)}分
                  </p>
                  <p className="mt-2 text-lg font-bold">選んだ理由</p>
                  <ul className="list-disc pl-6 text-lg">
                    {c.reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => props.onShow(c.shelter)}
                    className={`${buttonClass} mt-3`}
                  >
                    地図で見る
                  </button>
                </article>
              ),
          )}
          <p className="text-base">
            距離は、まっすぐ測った長さです。実際の道のりは、もっと長くなります。
          </p>
        </div>
      )}

      <div className="mt-6 space-y-2 text-base">
        <p>※ 混雑・報告は、デモ用のサンプルです。</p>
        <p>出典：国土地理院「指定緊急避難場所・指定避難所データ」</p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={props.onSeedSamples}
            disabled={props.hasSamples}
            className={buttonClass}
          >
            {props.hasSamples ? "サンプルの報告：入っています" : "デモ：サンプルの報告を入れる"}
          </button>
          <button type="button" onClick={props.onExit} className={buttonClass}>
            平時にもどる（デモ）
          </button>
        </div>
      </div>
    </section>
  );
}
