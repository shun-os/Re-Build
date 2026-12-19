"use client";
// 避難所のシート：コインの刻印 → 一言報告 → 整理した結果（Figma の「目的地到着01〜03」）
import { useState } from "react";
import { checkinStatus, CHECKIN_RADIUS_M } from "@/lib/checkin";
import { directionLabel, formatDistance, walkMinutes, type LatLng } from "@/lib/geo";
import type { StoredReport } from "@/lib/localStore";
import type { Region } from "@/lib/regions";
import { relativeTime } from "@/lib/relativeTime";
import type { Shelter } from "@/lib/shelters";
import { ITEM_KEYS, MIN_VOTERS, tally } from "@/lib/summary";
import ItemIcon from "./ItemIcon";
import { extraRemarks } from "@/lib/remarks";
import { KIND_STYLE } from "./kindStyle";
import { CoinMint, primaryButton, Sheet, subButton } from "./ui";

type Props = {
  shelter: Shelter;
  region?: Region; // コインの対象外（新宿区の外）は、ない
  position: LatLng | null;
  mintedAt: string | undefined;
  reports: StoredReport[]; // この避難所の報告だけ（共有を使うときは、みんなの報告も入る）
  sharing: boolean; // 報告をみんなと共有するスイッチが入っているか
  onMint: () => void;
  onReport: (body: string) => StoredReport;
  onSetGoal: () => void;
  onMoveHere: () => void;
  onClose: () => void;
};

const MAX_LENGTH = 200;
const SHOWN_REPORTS = 3; // 報告の一覧に出す件数
// 共有の結果。色ではなく文で伝える
const SHARE_LABEL: Record<NonNullable<StoredReport["shareStatus"]>, string> = {
  sending: "みんなに共有しています…",
  shared: "みんなに共有しました。",
  duplicate: "この避難所には今日もう共有したので、この端末にだけ保存しました（共有は1日1回）。",
  pending: "電波が戻ったら、みんなに共有します。",
};
const EXAMPLES = [
  "入口に階段が3段あって車いすはきつい",
  "スロープがあって車いすでも入れた",
  "トイレは和式しかなかった",
  "多目的トイレがあった",
  "犬は入れないと張り紙があった",
  "夜は周りが暗い",
];

export default function SpotSheet(props: Props) {
  const { shelter, region, position, mintedAt, reports } = props;
  const [celebrate, setCelebrate] = useState(false); // 刻印した直後だけ、アニメーションを出す
  const [body, setBody] = useState("");
  const [savedId, setSavedId] = useState<string | null>(null);
  // 保存した報告を毎回探す（AI の答えで置きかわったら、表示も変わる）
  const saved = reports.find((r) => r.id === savedId);
  const status = position ? checkinStatus(position, shelter) : null;
  // 今日（日本時間）、この避難所へ共有ずみなら、続きの入力を止める（共有は1日1回。何件も端末に溜めない）
  const jstDay = (iso: string) =>
    new Date(iso).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" });
  const today = jstDay(new Date().toISOString());
  const lockedToday =
    props.sharing &&
    reports.some(
      (r) =>
        !r.voter &&
        !r.isSample &&
        (r.shareStatus === "shared" || r.shareStatus === "duplicate") &&
        jstDay(r.createdAt) === today,
    );
  const tallies = tally(reports);

  return (
    <Sheet title={shelter.name} onClose={props.onClose}>
      <p className="text-base text-(--ink-secondary)">
        {KIND_STYLE[shelter.kind].label}
        {shelter.address && `・${shelter.address}`}
        {position &&
          status &&
          status.meters >= 20 &&
          `・${directionLabel(position, shelter)}へ ${formatDistance(status.meters)}（直線・徒歩約${walkMinutes(status.meters)}分）`}
      </p>

      <div className="flex flex-col items-center gap-1 text-center">
        {region ? (
          <>
            <CoinMint region={region.id} minted={!!mintedAt} celebrate={celebrate} size={140} />
            <p className="text-lg font-black">{region.coin}</p>
          </>
        ) : (
          <p className="text-base font-bold">ご当地コインは、新宿区の避難所だけです</p>
        )}
        <p className="text-base text-(--ink-secondary)" role="status">
          {mintedAt
            ? `${region ? "刻印" : "チェックイン"}しました（${new Date(mintedAt).toLocaleDateString("ja-JP")}）`
            : !status
              ? `現在地を決めると、${region ? "刻印" : "チェックイン"}できるかを調べます`
              : status.ok
                ? `${region ? "刻印" : "チェックイン"}できます`
                : `あと ${formatDistance(status.meters - CHECKIN_RADIUS_M)} 近づくと${region ? "刻印" : "チェックイン"}できます`}
        </p>
      </div>

      {!mintedAt && (
        <div className="space-y-3">
          <button
            type="button"
            className={primaryButton}
            disabled={!status?.ok}
            onClick={() => {
              setCelebrate(true);
              props.onMint();
            }}
          >
            {region ? "ご当地コインを刻印する" : "チェックインする"}
          </button>
          <button type="button" className={subButton} onClick={props.onSetGoal}>
            この避難所を目的地にする
          </button>
          <button type="button" className={subButton} onClick={props.onMoveHere}>
            歩いて近づく（デモ）
          </button>
          <p className="text-center text-sm">移動中は画面を見なくてOK。着いたら開いてください。</p>
        </div>
      )}

      {mintedAt && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!body.trim()) return;
            setSavedId(props.onReport(body.trim()).id);
            setBody("");
          }}
        >
          <label htmlFor="report-body" className="block text-lg font-black">
            気づいたことを一言報告
          </label>
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((t) => {
              // 入力欄に入っている文は「選択中」。もう一度押すと外れる（同じ文が2回入らない）
              const parts = body.split("。");
              const picked = parts.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={picked}
                  disabled={lockedToday}
                  onClick={() => {
                    const next = picked
                      ? parts.filter((p) => p !== t)
                      : [...parts.filter(Boolean), t];
                    setBody(next.join("。").slice(0, MAX_LENGTH));
                  }}
                  className={`min-h-11 rounded-full border px-4 text-base font-bold ${
                    picked
                      ? "border-(--brand-primary-depth) bg-(--brand-primary-depth) text-white"
                      : "border-(--border-subtle) bg-(--surface-base)"
                  }`}
                >
                  {/* 色だけに頼らず、印でも分かるようにする */}
                  {picked && "✓ "}
                  {t}
                </button>
              );
            })}
          </div>
          <textarea
            id="report-body"
            aria-describedby="report-note"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            disabled={lockedToday}
            maxLength={MAX_LENGTH}
            rows={3}
            placeholder="例：入口は東門。段差なしで入れた"
            className="w-full rounded-2xl border-2 border-(--border-subtle) bg-(--surface-base) p-3 text-lg"
          />
          <p id="report-note" className="text-base font-bold">
            名前や電話番号など、個人の情報は書かないでください。
          </p>
          {/* いまは簡易ルールで整理する。AIにつなぐまで「AI」とは書かない */}
          <button type="submit" className={primaryButton} disabled={!body.trim() || lockedToday}>
            項目に整理する
          </button>
          {saved && (
            <p role="status" className="rounded-2xl bg-(--brand-soft) p-3 text-base font-bold">
              {Object.keys(saved.items).length === 0
                ? "受け取りました。項目は見つかりませんでした。"
                : `整理しました（${saved.parser === "rule" ? "簡易ルール" : "AI"}）：${ITEM_KEYS.filter(
                    (k) => saved.items[k] !== undefined,
                  )
                    .map((k) => `${k}：${saved.items[k]}`)
                    .join("、")}`}
              {props.sharing && saved.shareStatus && saved.shareStatus !== "duplicate" && (
                <span className="mt-1 block font-normal">{SHARE_LABEL[saved.shareStatus]}</span>
              )}
            </p>
          )}
          {lockedToday && saved?.shareStatus !== "duplicate" && (
            <p role="status" className="rounded-2xl bg-(--brand-soft) p-3 text-base font-bold">
              今日は、この避難所への共有ずみです。続きの報告は、明日できます。
            </p>
          )}
          {/* 1日1回の制限で共有できなかったとき。見落とさないよう、目立つ枠で出す。
              色だけに頼らず、「！」と文でも伝える。報告はこの端末に保存されている */}
          {props.sharing && saved?.shareStatus === "duplicate" && (
            <div
              role="alert"
              className="rounded-2xl border-2 border-amber-600 bg-amber-100 p-3 text-base font-bold text-amber-950"
            >
              <p className="text-lg font-black">！ 今日はもう共有しています</p>
              <p className="mt-1">
                この避難所への共有は、1日1回までです。今回の報告は、この端末にだけ保存しました。明日、また共有できます。
              </p>
            </div>
          )}
        </form>
      )}

      <div>
        <h3 className="text-lg font-black">集まった情報</h3>
        {tallies.length === 0 ? (
          <p className="text-base">まだ報告がありません。</p>
        ) : (
          <ul className="mt-1 space-y-2">
            {tallies.map((t) => (
              <li
                key={t.key}
                className="flex items-center gap-3 rounded-2xl bg-(--surface-elevated) px-3 py-2 text-base font-bold"
              >
                {/* 項目名は、文字ではなくアイコンで（読み上げ用の名前は、アイコンに付いている） */}
                <ItemIcon name={t.key} />
                <span>
                  {t.status === "confirmed" && `${t.value}　${t.agree}/${t.total}人`}
                  {t.status === "checking" && `${t.value}　確認中 ${t.total}/${MIN_VOTERS}`}
                  {t.status === "split" && `意見が分かれています（${t.total}人）`}
                  {t.hasSample && <span className="font-normal">・サンプルを含む</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
        {(() => {
          // 項目（バリアフリー〜入口）に入らなかった言葉だけを、「ほかの気づき」として出す。
          // 項目にまとめた内容は上に出ているので、文を全部は出さない。同じ言葉は1回だけ、新しい3件まで
          const remarks = [...reports]
            .filter((r) => !r.voter) // ほかの人の報告の文は、サーバーが見せない（いたずら・個人情報対策）
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .flatMap((r) => extraRemarks(r.body).map((text) => ({ id: r.id, text, r })))
            .filter((x, i, all) => all.findIndex((y) => y.text === x.text) === i);
          if (remarks.length === 0) return null;
          return (
            // 画面の広いとき（タブレット・パソコン）だけ出す。スマホでは、上の項目だけにして短くする
            <div className="hidden sm:block">
              <h4 className="mt-3 text-base font-black">ほかの気づき</h4>
              <ul className="mt-1 list-disc pl-6 text-base">
                {remarks.slice(0, SHOWN_REPORTS).map((x) => (
                  <li key={`${x.id}-${x.text}`}>
                    {x.text}
                    {/* デモ用のサンプルだけ、だれが・いつかを出す（本物の報告は、いままでどおり） */}
                    {x.r.isSample && `（テストユーザー・サンプル：${relativeTime(x.r.createdAt)}）`}
                  </li>
                ))}
              </ul>
              {remarks.length > SHOWN_REPORTS && (
                <p className="mt-1 text-sm">ほか{remarks.length - SHOWN_REPORTS}件</p>
              )}
            </div>
          );
        })()}
        {reports.some((r) => r.voter) && (
          <p className="mt-1 text-sm">
            ほかの人の報告：{reports.filter((r) => r.voter).length}
            件（文は表示せず、上の項目にまとめています）
          </p>
        )}
        <p className="mt-2 text-sm">
          {props.sharing
            ? "コインはこの端末の中にだけ保存します。報告の文と整理した項目は、みんなと共有します（1つの避難所に1日1回）。位置情報は送りません。"
            : "チェックと報告は、この端末の中にだけ保存します（デモ）。整理のために、報告の文だけをサーバーに送ります。位置情報は送りません。"}
        </p>
      </div>
    </Sheet>
  );
}
