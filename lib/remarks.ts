// 報告の文から、6つの項目（バリアフリー・段差・トイレ・ペット・夜の明るさ・入口）に
// 入らなかった言葉だけを取り出す。例：
//   「犬は入れないと張り紙があった。トイレは和式しかなかった。エアコンはあった」→「エアコンはあった」
// 項目にまとめた内容は、「集まった情報」にすでに出ているので、文を全部は出さない。
// 文は「。」で区切り、1文ずつ簡易ルール（parseReport）にかけて、項目が1つも取れない文を「ほかの気づき」にする
import { parseReport } from "./parseReport";

export function extraRemarks(body: string): string[] {
  return body
    .split(/[。\n]/)
    .map((s) => s.trim())
    .filter((s) => s !== "" && Object.keys(parseReport(s)).length === 0);
}
