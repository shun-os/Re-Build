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
const PARSER_NAME: Record<string, string> = {
  rule: "簡易ルール",
  hosted: "AI・Gemma 4",
  adaption: "AI・学習したモデル",
};

// ボタンは短い言葉で2〜3行に収め、押すと AI が整理しやすい文を入力欄へ入れる
const EXAMPLES: { label: string; text: string }[] = [
  { label: "階段あり", text: "入口に階段が3段あって車いすはきつい" },
  { label: "スロープあり", text: "スロープがあって車いすでも入れた" },
  { label: "和式のみ", text: "トイレは和式しかなかった" },
  { label: "多目的トイレあり", text: "多目的トイレがあった" },
  { label: "ペット不可", text: "犬は入れないと張り紙があった" },
  { label: "夜が暗い", text: "夜は周りが暗い" },
];

export default function SpotSheet(props: Props) {
  const { shelter, region, position, mintedAt, reports } = props;
  const [celebrate, setCelebrate] = useState(false); // 刻印した直後だけ、アニメーションを出す
  const [body, setBody] = useState("");
  const status = position ? checkinStatus(position, shelter) : null;
  // 今日（日本時間）、この避難所へ共有ずみなら、続きの入力を止める（共有は1日1回。何件も端末に溜めない）
  const jstDay = (iso: string) =>
    new Date(iso).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" });
  const today = jstDay(new Date().toISOString());
  // 自分の報告（ほかの人の報告とサンプルは除く）。新しい順
  const mine = reports
    .filter((r) => !r.voter && !r.isSample)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // 今日、この避難所に自分の報告があれば、もう入力させない（1つの避難所に1日1回）。
  // 共有がうまくいったかどうか（shareStatus）では決めない。送信中・電波待ち・失敗でも、
  // 「今日もう報告した」ことは変わらないため。以前はここで shared/duplicate だけを見ていて、
  // 電波待ちの報告があると何度でも入力できてしまっていた
  const todayReport = mine.find((r) => jstDay(r.createdAt) === today);
  const lockedToday = !!todayReport;
  const tallies = tally(reports);
  const todayItemKeys = todayReport
    ? ITEM_KEYS.filter((k) => todayReport.items[k] !== undefined)
    : [];

  return (
    <Sheet title={shelter.name} onClose={props.onClose}>
      <p className="text-sm font-bold text-(--ink-secondary)">
        {KIND_STYLE[shelter.kind].label}
        {shelter.address && `・${shelter.address}`}
        {position &&
          status &&
          status.meters >= 20 &&
          `・${directionLabel(position, shelter)}へ ${formatDistance(status.meters)}（直線・徒歩約${walkMinutes(status.meters)}分）`}
      </p>

      {/* コインの主役カード（ミント背景で囲み、刻印状態はバッジで一目で分かるように） */}
      <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-(--border-subtle) bg-(--surface-base) px-3 py-3 text-center">
        {region ? (
          <>
            <CoinMint region={region.id} minted={!!mintedAt} celebrate={celebrate} size={112} />
            <p className="text-base font-black">{region.coin}</p>
          </>
        ) : (
          <p className="text-base font-bold">ご当地コインは、新宿区の避難所だけです</p>
        )}
        <p
          role="status"
          className={`rounded-full px-3 py-0.5 text-sm font-bold ${
            mintedAt || status?.ok
              ? "bg-(--brand-soft) text-(--brand-primary-depth)"
              : "bg-white text-(--ink-secondary)"
          }`}
        >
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
        <div className="space-y-2.5">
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
          {/* デモ用ボタンは点線枠にして本番ボタンと区別しやすくする */}
          <button
            type="button"
            onClick={props.onMoveHere}
            className="min-h-11 w-full rounded-2xl border-2 border-dashed border-(--border-subtle) bg-white px-4 py-2 text-base font-bold text-(--ink-secondary) transition active:scale-[0.98]"
          >
            歩いて近づく（デモ）
          </button>
          <p className="text-center text-xs font-bold text-(--ink-secondary)">
            移動中は画面を見なくてOK。着いたら開いてください。
          </p>
        </div>
      )}

      {mintedAt && !lockedToday && (
        <form
          className="space-y-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!body.trim()) return;
            props.onReport(body.trim()); // 保存すると今日の報告になり、入力欄が「すみました」の枠に変わる
            setBody("");
          }}
        >
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="report-body" className="text-base font-black">
              気づいたことを一言報告
            </label>
            <span className="text-xs font-bold text-(--ink-secondary) tabular-nums">
              {body.length} / {MAX_LENGTH}文字
            </span>
          </div>
          {/* 短いラベルのチップで2〜3行に収め、すぐ下の入力欄が画面内に見えるようにする */}
          <div className="flex flex-wrap gap-1.5">
            {EXAMPLES.map((ex) => {
              // 入力欄に入っている文は「選択中」。もう一度押すと外れる（同じ文が2回入らない）
              const parts = body.split("。");
              const picked = parts.includes(ex.text);
              return (
                <button
                  key={ex.text}
                  type="button"
                  aria-pressed={picked}
                  onClick={() => {
                    const next = picked
                      ? parts.filter((p) => p !== ex.text)
                      : [...parts.filter(Boolean), ex.text];
                    setBody(next.join("。").slice(0, MAX_LENGTH));
                  }}
                  className={`min-h-10 rounded-full border px-3 text-sm font-bold transition active:scale-[0.97] ${
                    picked
                      ? "border-(--brand-primary-depth) bg-(--brand-primary-depth) text-white"
                      : "border-(--border-subtle) bg-(--surface-base) text-(--ink-primary)"
                  }`}
                >
                  {/* 色だけに頼らず、印でも分かるようにする */}
                  {picked && "✓ "}
                  {ex.label}
                </button>
              );
            })}
          </div>
          <textarea
            id="report-body"
            aria-describedby="report-note"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={MAX_LENGTH}
            rows={2}
            placeholder="例：入口は東門。段差なしで入れた"
            className="w-full rounded-2xl border-2 border-(--border-subtle) bg-(--surface-base) p-3 text-base"
          />
          <p id="report-note" className="text-sm font-bold text-(--ink-primary)">
            名前や電話番号など、個人の情報は書かないでください。
          </p>
          <p className="text-xs text-(--ink-secondary)">
            整理のために、報告の文を外部のAIサービス（Adaption）に送ることがあります。
          </p>
          {/* いまは簡易ルールで整理する。AIにつなぐまで「AI」とは書かない */}
          <button type="submit" className={primaryButton} disabled={!body.trim()}>
            項目に整理する
          </button>
        </form>
      )}

      {/* 今日の報告がすんだら、入力欄の代わりにこの枠だけを出す（入力欄を残すと、また送れると思ってしまう） */}
      {mintedAt && todayReport && (
        <div
          role="status"
          className="space-y-2.5 rounded-2xl border border-(--border-subtle) bg-(--brand-soft) p-4 text-base"
        >
          <p className="text-base font-black text-(--brand-primary-depth)">
            ✓ 今日の報告はすみました
          </p>
          <p className="text-sm font-bold text-(--ink-primary)">「{todayReport.body}」</p>
          {todayItemKeys.length === 0 ? (
            <p className="text-sm text-(--ink-secondary)">項目は見つかりませんでした。</p>
          ) : (
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-(--brand-primary-depth)">
                整理しました（{PARSER_NAME[todayReport.parser] ?? "AI"}）
              </p>
              <ul className="flex flex-wrap gap-1.5">
                {todayItemKeys.map((k) => (
                  <li
                    key={k}
                    className="inline-flex items-center gap-1.5 rounded-full border border-(--border-subtle) bg-white px-3 py-1 text-sm font-black text-(--ink-primary)"
                  >
                    <span className="text-(--brand-primary-depth)">
                      <ItemIcon name={k} size={18} />
                    </span>
                    <span>
                      {k}：{todayReport.items[k]}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {props.sharing && todayReport.shareStatus && todayReport.shareStatus !== "duplicate" && (
            <p className="text-sm font-bold text-(--ink-primary)">
              {SHARE_LABEL[todayReport.shareStatus]}
            </p>
          )}
          <p className="text-xs text-(--ink-secondary)">
            この避難所には、明日また報告できます（1日1回）。
          </p>
        </div>
      )}
      {/* 別の端末・アカウントで先に共有されていて、データベースの「1日1回」で止まったとき */}
      {props.sharing && todayReport?.shareStatus === "duplicate" && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-amber-600 bg-amber-100 p-3 text-base font-bold text-amber-950"
        >
          <p className="text-lg font-black">！ 共有はできませんでした</p>
          <p className="mt-1">今日はもう共有ずみのため、この報告はこの端末にだけ保存しました。</p>
        </div>
      )}

      <div>
        <h3 className="text-base font-black">集まった情報</h3>
        {tallies.length === 0 ? (
          <p className="mt-1 text-sm text-(--ink-secondary)">まだ報告がありません。</p>
        ) : (
          <ul className="mt-1.5 space-y-2">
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
          <p className="mt-2 text-xs text-(--ink-secondary)">
            ほかの人の報告：{reports.filter((r) => r.voter).length}
            件（文は表示せず、上の項目にまとめています）
          </p>
        )}
        <p className="mt-3 rounded-2xl border border-(--border-subtle) bg-(--surface-base) p-3 text-xs leading-relaxed text-(--ink-secondary)">
          {props.sharing
            ? "コインはこの端末の中にだけ保存します。報告の文と整理した項目は、みんなと共有します（1つの避難所に1日1回）。整理のために、報告の文を外部のAIサービス（Adaption）に送ることがあります。位置情報は送りません。"
            : "チェックと報告は、この端末の中にだけ保存します（デモ）。整理のために、報告の文だけをサーバーに送ります（外部のAIサービス（Adaption）に送ることがあります）。位置情報は送りません。"}
        </p>
      </div>
    </Sheet>
  );
}
