// 報告の文を項目に整理する（仮の簡易ルール）
// Adaptionで学習したモデルが使えるようになったら、この関数の中身を差し替える
export type ReportItems = Partial<
  Record<"バリアフリー" | "段差" | "トイレ" | "ペット" | "夜の明るさ" | "入口", string>
>;

const NEG = /きつ|無理|入れな|通れな|ない|なかった|ダメ|だめ|不可|禁止/;

// 「段差はなかった」「階段がない」のような言い方。「階段しかない」は当てはまらない
const NO_STEP =
  /(段差|階段|坂)(は|が|も)?(一切|全く|まったく|全然|特に)?(なし|なく|ない|なかった|ありません)/g;

// 「多目的トイレはなかった」のように、その設備がないと言っているか。
// 「和式しかない」「和式だけ」は、和式があるという意味なので、当てはまらない
function lacks(t: string, word: string): boolean {
  return new RegExp(
    `(${word})(の)?(トイレ)?(は|が|も)?(一つも|ひとつも)?(なし|なく|ない|なかった|ありません)`,
  ).test(t);
}

export function parseReport(t: string): ReportItems {
  const r: ReportItems = {};
  // 段差がないという話の「ない」が、車いすやペットの判定にまざらないように、先に取りのぞく
  const rest = t.replace(NO_STEP, "").replace(/不自由しなかった|問題なかった/g, "大丈夫");
  if (/車いす|車椅子|ベビーカー/.test(t)) {
    const ok =
      /スロープ(が|も)?あ|エレベーター|入れた|OK|ok|大丈夫/.test(rest) &&
      !/きつ|無理|入れな/.test(rest);
    r["バリアフリー"] = ok ? "○" : NEG.test(rest) ? "×" : "不明";
  }
  const steps = t.match(/階段が?(\d+)段/);
  if (/階段|段差あり|段ある|坂/.test(rest)) r["段差"] = steps ? `あり（${steps[1]}段）` : "あり";
  else if (t.search(NO_STEP) >= 0 || /フラット/.test(t)) r["段差"] = "なし";
  if (/和式/.test(t) && !lacks(t, "和式"))
    r["トイレ"] = /しか|のみ|だけ/.test(t) ? "和式のみ" : "和式あり";
  if (/洋式/.test(t) && !lacks(t, "洋式")) r["トイレ"] = "洋式あり";
  if (/多目的|だれでもトイレ|誰でもトイレ/.test(t) && !lacks(t, "多目的|だれでも|誰でも"))
    r["トイレ"] = "多目的あり";
  if (/犬|猫|ペット/.test(t))
    r["ペット"] = /わから|分から/.test(t)
      ? "不明"
      : NEG.test(rest)
        ? "不可"
        : /可|OK|いい|大丈夫/.test(rest)
          ? "可"
          : "不明";
  // 「暗くない」「明るくない」は、どちらとも決めない
  if (/暗(?!くな[いか]|くはな)/.test(t)) r["夜の明るさ"] = "暗い";
  else if (/明る(い|く(?!な[いか]|はな))/.test(t)) r["夜の明るさ"] = "明るい";
  const gate = t.match(/(東|西|南|北|正)(門|口)/);
  if (gate) r["入口"] = gate[0];
  return r;
}
