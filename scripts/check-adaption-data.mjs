// 学習データ（data/adaption/*.csv）がルールどおりかを確かめるスクリプト。
// 使い方：npm run check:data  または  node scripts/check-adaption-data.mjs [CSVのパス]
// ルールの出どころ：CLAUDE.md「7. Adaption」と docs/design.md「5.1 項目」
import { readFileSync } from "node:fs";

const DEFAULT_PATH = "data/adaption/reports_sample.csv";

// 使ってよい項目。この並びが、そのまま「正しい順番」になる。
const KEY_ORDER = ["バリアフリー", "段差", "トイレ", "ペット", "夜の明るさ", "入口"];

// 項目ごとに「使ってよい値」を判定する関数。入口だけは、文に書かれた言葉を認める。
const VALUE_RULES = {
  バリアフリー: { text: "○／×／不明", ok: (v) => ["○", "×", "不明"].includes(v) },
  段差: {
    text: "なし／あり／あり（N段）",
    ok: (v) => v === "なし" || v === "あり" || /^あり（[0-9]+段）$/.test(v),
  },
  トイレ: {
    text: "洋式あり／和式のみ／和式あり／多目的あり",
    ok: (v) => ["洋式あり", "和式のみ", "和式あり", "多目的あり"].includes(v),
  },
  ペット: { text: "可／不可／不明", ok: (v) => ["可", "不可", "不明"].includes(v) },
  夜の明るさ: { text: "明るい／暗い", ok: (v) => ["明るい", "暗い"].includes(v) },
  入口: { text: "文に書かれた言葉（空でない文字）", ok: (v) => v.trim() !== "" },
};

// CSVを「行の配列」に直す。引用符つきの項目（"" と、項目の中の改行）に対応する。
// 各行には、元のファイルで何行目から始まるか（line）を持たせる。
function parseCsv(text) {
  const rows = [];
  let fields = [];
  let field = "";
  let inQuotes = false;
  let line = 1; // いま読んでいる位置の行番号
  let startLine = 1; // この行が始まった行番号

  const endRow = () => {
    fields.push(field);
    rows.push({ line: startLine, fields });
    fields = [];
    field = "";
  };

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        inQuotes = false;
      } else {
        if (c === "\n") line++;
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      fields.push(field);
      field = "";
    } else if (c === "\r") {
      // Windows の改行（\r\n）は \n 側で処理する
    } else if (c === "\n") {
      endRow();
      line++;
      startLine = line;
    } else {
      field += c;
    }
  }
  // 最後の行に改行がない場合
  if (field !== "" || fields.length > 0) endRow();
  return rows;
}

const errors = [];
const addError = (line, message) => errors.push(`${line}行目：${message}`);

const path = process.argv[2] ?? DEFAULT_PATH;
let text;
try {
  text = readFileSync(path, "utf8");
} catch {
  console.error(`ファイルが読めません：${path}`);
  process.exit(1);
}
if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // BOM を取る

const rows = parseCsv(text);

// 見出し行
if (
  rows.length === 0 ||
  rows[0].fields.length !== 2 ||
  rows[0].fields[0] !== "prompt" ||
  rows[0].fields[1] !== "completion"
) {
  addError(1, "見出しが「prompt,completion」になっていません");
}

const seenPrompts = new Map(); // prompt → 最初に出てきた行番号

for (const { line, fields } of rows.slice(1)) {
  if (fields.length === 1 && fields[0].trim() === "") continue; // 空行は無視

  if (fields.length !== 2) {
    addError(line, `列の数が ${fields.length} です（prompt と completion の2列にしてください）`);
    continue;
  }
  const [prompt, completion] = fields;

  // prompt の確認
  if (prompt.trim() === "") {
    addError(line, "prompt（報告の文）が空です");
  } else if (seenPrompts.has(prompt)) {
    addError(line, `prompt が ${seenPrompts.get(prompt)}行目と重複しています：「${prompt}」`);
  } else {
    seenPrompts.set(prompt, line);
  }

  // completion の確認：JSON として読めるか
  let obj;
  try {
    obj = JSON.parse(completion);
  } catch {
    addError(line, `completion が JSON として読めません：${completion}`);
    continue;
  }
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) {
    addError(line, `completion は { } の形にしてください：${completion}`);
    continue;
  }

  // 項目と値の確認
  const keys = Object.keys(obj);
  for (const key of keys) {
    if (!KEY_ORDER.includes(key)) {
      addError(line, `使えない項目「${key}」があります（使える項目：${KEY_ORDER.join("、")}）`);
      continue;
    }
    const value = obj[key];
    if (typeof value !== "string") {
      addError(line, `項目「${key}」の値は文字列にしてください：${JSON.stringify(value)}`);
    } else if (!VALUE_RULES[key].ok(value)) {
      addError(
        line,
        `項目「${key}」の値「${value}」は使えません（使える値：${VALUE_RULES[key].text}）`,
      );
    }
  }

  // 順番の確認（使える項目だけを取り出して、決めた順に並んでいるか）
  const known = keys.filter((k) => KEY_ORDER.includes(k));
  const sorted = [...known].sort((a, b) => KEY_ORDER.indexOf(a) - KEY_ORDER.indexOf(b));
  if (known.join() !== sorted.join()) {
    addError(
      line,
      `項目の順番がちがいます（いま：${known.join("、")} ／ 正しい順：${sorted.join("、")}）`,
    );
  }
}

const count = rows.length - 1;
if (errors.length > 0) {
  console.error(`学習データに ${errors.length} 件のまちがいがあります（${path}）`);
  for (const e of errors) console.error(`  ${e}`);
  process.exit(1);
}
console.log(`OK：${count} 件すべてルールどおりです（${path}）`);
