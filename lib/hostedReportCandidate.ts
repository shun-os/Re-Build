// Adaption のホストモデル（Gemma 4 26B）で、報告の文を6項目のJSONに整理する。
// だむんさん作（SafeLink_Hosted_API_Handoff、2026-12-19）。サーバー側だけで使う。画面側のコードから import しない。
// 開発用20件：完全一致 17/20、JSONの形と値 20/20、平均 1.199秒、最大 5.235秒（Colab→Adaption で測定）
const SYSTEM_PROMPT =
  '避難所のコメントをJSONに変換する。\n\n使用可能なキーと順序：\nバリアフリー、段差、トイレ、ペット、夜の明るさ、入口。\n\nバリアフリー：○、×、不明\n段差：なし、あり、あり（N段）\nトイレ：洋式あり、和式のみ、和式あり、多目的あり\nペット：可、不可、不明\n夜の明るさ：明るい、暗い\n入口：文章中の実際に利用する入口の名称\n\n必須ルール：\n・記載のない項目は出力しない。\n・不明は、確認できないと明記された場合のみ使う。\n・段差だけでバリアフリーを判断しない。\n・和式のみは、洋式がないと確認できた場合のみ使う。\n・指定外のキーや推測した情報は禁止。\n・関連情報がない場合は{}を返す。\n・JSON以外は出力しない。\n\n例：\n入力：昼に毛布を受け取りました。\n出力：{}\n\n入力：和式便器を1つ見ました。他は未確認。\n出力：{"トイレ":"和式あり"}\n\n入力：裏口から入りました。途中に4段の階段があります。\n出力：{"段差":"あり（4段）","入口":"裏口"}\n\n入力：動物の受け入れについては確認できませんでした。\n出力：{"ペット":"不明"}\n\n追加の厳守事項：\n・まず本文に明示された事実がある項目だけを選び、該当しない項目のキーは絶対に出力しない。空欄の補完は禁止。\n・「段差：なし」は段差がないと明示されているときだけ。段差や階段の記述自体がなければ省略する。\n・バリアフリーは車いす等で実際に通行できる／できない事実から抽出する。単なる設備の有無だけで決めない。\n・ある設備を確認できないという記述は、他の項目の不明・不可・なしの根拠にしてはいけない。\n・否定がどの対象にかかるか確認する。「洋式がない」なら和式の存在と区別し、「禁止されていない」と「禁止」を区別する。\n・入口は実際に利用した、または利用するよう案内された入口の具体的名称だけ。単なる場所・入口の一般的な言及、利用できなかった入口、本文にない名称は出力しない。\n・物資配布、待ち時間などしか書かれていない場合は {}。無関係な情報から施設情報を推測しない。\n・最終出力はJSONオブジェクトのみ。理由や思考過程を付けない。\n';

export type ReportItems = Partial<
  Record<"バリアフリー" | "段差" | "トイレ" | "ペット" | "夜の明るさ" | "入口", string>
>;
const ENDPOINT = "https://api.prod.adaptionlabs.ai/api/v1/responses";
export const HOSTED_MODEL = "gemma-4-26b-a4b-it";
const KEYS = ["バリアフリー", "段差", "トイレ", "ペット", "夜の明るさ", "入口"] as const;
const VALUES: Record<string, readonly string[]> = {
  バリアフリー: ["○", "×", "不明"],
  段差: ["なし", "あり"],
  トイレ: ["洋式あり", "和式のみ", "和式あり", "多目的あり"],
  ペット: ["可", "不可", "不明"],
  夜の明るさ: ["明るい", "暗い"],
};
// 「文に書かれていない項目は出さない」（Blueprint）を、コードでも守るための決まり。
// 項目ごとに、この言葉が文に1つもなければ、その項目を捨てる（Gemma が文にないことを足したとき用）。
// 入口は、別の決まり（値そのものが文に入っていること）があるので、ここには入れない。
// 言葉が足りないと、正しい項目まで捨ててしまう。足りない言い方を見つけたら、ここに足す
export const EVIDENCE_WORDS: Record<string, readonly string[]> = {
  バリアフリー: [
    "車いす",
    "車椅子",
    "車イス",
    "バリアフリー",
    "スロープ",
    "エレベーター",
    "段差",
    "階段",
    "手すり",
    "ベビーカー",
  ],
  段差: ["段", "階段", "段差", "フラット", "平ら", "坂", "ステップ"],
  トイレ: ["トイレ", "便所", "お手洗い", "和式", "洋式", "便器"],
  ペット: ["ペット", "犬", "猫", "動物", "イヌ", "ネコ", "わんちゃん", "ワンちゃん", "ケージ"],
  夜の明るさ: ["夜", "暗", "明る", "街灯", "照明", "灯り", "あかり", "ライト"],
};
export function validateCandidate(raw: unknown, text: string): ReportItems | null {
  if (typeof raw !== "string" || raw.length > 4096) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const entries = Object.entries(value);
    if (
      entries.some(([k, v]) => !KEYS.includes(k as (typeof KEYS)[number]) || typeof v !== "string")
    )
      return null;
    // A flat object with string-only members has exactly two JSON string tokens per member.
    // Reject duplicate keys even when JSON.parse would silently keep the last value.
    // （s フラグは外した：JSON の文字列には生の改行が入らないので、なくても同じ結果になる）
    const tokens = raw.match(/"(?:\\.|[^"\\])*"/g) ?? [];
    if (tokens.length !== entries.length * 2) return null;
    const items: ReportItems = {};
    const dropped: string[] = []; // 文に根拠がなくて外した項目
    for (const key of KEYS) {
      const v = (value as Record<string, string>)[key];
      if (!Object.prototype.hasOwnProperty.call(value, key)) continue;
      if (key === "入口") {
        // Conservative guard, not proof of an actual usable entrance.
        if (!v.trim() || !text.includes(v) || ["入口", "出入口", "門", "不明"].includes(v))
          return null;
      } else if (!VALUES[key].includes(v) && !(key === "段差" && /^あり（[1-9][0-9]*段）$/.test(v)))
        return null;
      // 文に根拠の言葉が1つもない項目だけを外す（答え全体は捨てない）
      if (key !== "入口" && !EVIDENCE_WORDS[key].some((w) => text.includes(w))) {
        dropped.push(key);
        continue;
      }
      items[key] = v;
    }
    // ログに書くのは、外した項目の名前だけ（報告の文と API キーは書かない）
    if (dropped.length > 0)
      console.info(`[SafeLink整理] 文にない項目を外しました：${dropped.join("、")}`);
    // 答えがあったのに全部外れたら、使えない答えとして、簡易ルールに戻す
    if (entries.length > 0 && Object.keys(items).length === 0) return null;
    return items;
  } catch {
    return null;
  }
}
type Config = { enabled: boolean; apiKey?: string; timeoutMs?: number };

// うまくいかなかった理由を、Vercel の Logs に1行だけ残す。
// キーと報告の文は書かない（ログを見られる人に、秘密や個人の情報が渡らないように）
function logSkip(reason: string): null {
  console.warn(`[SafeLink整理] Gemma を使わず簡易ルールにしました：${reason}`);
  return null;
}
export async function requestHostedCandidate(
  text: string,
  config: Config,
  fetcher: typeof fetch = fetch,
): Promise<ReportItems | null> {
  if (!config.enabled) return logSkip("SAFELINK_HOSTED_ENABLED が 1 ではない");
  if (!config.apiKey) return logSkip("ADAPTION_API_KEY が空");
  if (typeof text !== "string" || !text.trim() || text.length > 200)
    return logSkip("報告の文が空か、200文字をこえている");
  try {
    const response = await fetcher(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + config.apiKey },
      body: JSON.stringify({
        model: HOSTED_MODEL,
        instructions: SYSTEM_PROMPT,
        input: text,
        max_output_tokens: 192,
        temperature: 0,
        stream: false,
        store: false,
      }),
      signal: AbortSignal.timeout(config.timeoutMs ?? 2800),
      redirect: "error",
      cache: "no-store",
    });
    if (!response.ok) return logSkip(`API の返事が ${response.status}`);
    const result = await response.json();
    if (result?.status !== "completed")
      return logSkip(`API の status が ${String(result?.status).slice(0, 40)}`);
    if (result?.model !== HOSTED_MODEL)
      return logSkip(`モデル名がちがう（${String(result?.model).slice(0, 60)}）`);
    const items = validateCandidate(result.output_text, text);
    if (items === null) return logSkip("答えの形が決まりに合わない");
    console.info("[SafeLink整理] Gemma で整理しました");
    return items;
  } catch (e) {
    return logSkip(e instanceof Error ? `通信の失敗（${e.name}）` : "通信の失敗");
  }
}
