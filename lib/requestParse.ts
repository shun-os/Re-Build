// 画面から窓口（/api/parse-report）を呼ぶ。送るのは報告の文だけ（位置情報は送らない）。
// 失敗した・電波がない・AIでなかったときは null。画面は、先に出した簡易ルールの答えのままにする
import type { ReportItems } from "./parseReport";

// 窓口は、1つの方法に3秒、2つで最大6秒待つ。それより少し長く待つ
const TIMEOUT_MS = 7000;

export type AiResult = { items: ReportItems; parser: "adaption" | "hosted" };

export async function requestParse(text: string): Promise<AiResult | null> {
  try {
    const response = await fetch("/api/parse-report", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { items?: unknown; parser?: unknown };
    if (data.parser !== "adaption" && data.parser !== "hosted") return null;
    if (!data.items || typeof data.items !== "object") return null;
    return { items: data.items as ReportItems, parser: data.parser };
  } catch {
    return null;
  }
}
