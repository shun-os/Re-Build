// 報告の文を項目に整理する（仮の簡易ルール）
// Adaptionで学習したモデルが使えるようになったら、この関数の中身を差し替える
export type ReportItems = Partial<
  Record<"バリアフリー" | "段差" | "トイレ" | "ペット" | "夜の明るさ" | "入口", string>
>;

const NEG = /きつ|無理|入れな|通れな|ない|なかった|ダメ|だめ|不可|禁止/;

export function parseReport(t: string): ReportItems {
  const r: ReportItems = {};
  if (/車いす|車椅子|ベビーカー/.test(t)) {
    const ok =
      /スロープ(が|も)?あ|エレベーター|入れた|OK|ok|大丈夫/.test(t) && !/きつ|無理|入れな/.test(t);
    r["バリアフリー"] = ok ? "○" : NEG.test(t) ? "×" : "不明";
  }
  const steps = t.match(/階段が?(\d+)段/);
  if (/階段|段差あり|段ある|坂/.test(t)) r["段差"] = steps ? `あり（${steps[1]}段）` : "あり";
  if (/段差なし|段差がない|フラット/.test(t)) r["段差"] = "なし";
  if (/和式/.test(t)) r["トイレ"] = /しか|のみ|だけ/.test(t) ? "和式のみ" : "和式あり";
  if (/洋式/.test(t)) r["トイレ"] = "洋式あり";
  if (/多目的|だれでもトイレ|誰でもトイレ/.test(t)) r["トイレ"] = "多目的あり";
  if (/犬|猫|ペット/.test(t))
    r["ペット"] = NEG.test(t) ? "不可" : /可|OK|いい|大丈夫/.test(t) ? "可" : "不明";
  if (/暗/.test(t)) r["夜の明るさ"] = "暗い";
  else if (/明るい/.test(t)) r["夜の明るさ"] = "明るい";
  const gate = t.match(/(東|西|南|北|正)(門|口)/);
  if (gate) r["入口"] = gate[0];
  return r;
}
