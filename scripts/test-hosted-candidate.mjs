// lib/hostedReportCandidate.ts の模擬テスト（だむんさん作）。外のAPIは呼ばない。実行：node scripts/test-hosted-candidate.mjs
import assert from "node:assert/strict";
import {
  validateCandidate,
  requestHostedCandidate,
  HOSTED_MODEL,
} from "../lib/hostedReportCandidate.ts";
assert.deepEqual(validateCandidate('{"段差":"なし"}', "段差なし"), { 段差: "なし" });
assert.deepEqual(validateCandidate("{}", "物資配布"), {});
assert.equal(validateCandidate('{"段差":"なし","段差":"あり"}', "段差なし"), null);
assert.equal(validateCandidate('{"入口":"入口"}', "入口に階段"), null);
assert.equal(validateCandidate('{"入口":"裏口"}', "階段"), null);
assert.equal(validateCandidate('{"トイレ":"不明"}', "トイレ"), null);
assert.equal(validateCandidate('{"段差":"あり（0段）"}', "段差"), null);
assert.equal(validateCandidate('{"未知":"値"}', "報告"), null);
assert.equal(validateCandidate('{"入口":null}', "報告"), null);
// 文に根拠がない項目だけを外す（答え全体は捨てない）。外したときは、項目名だけをログに出す
{
  const logs = [];
  const original = console.info;
  console.info = (m) => logs.push(m);
  try {
    assert.deepEqual(
      validateCandidate(
        '{"バリアフリー":"○","段差":"なし","トイレ":"和式のみ"}',
        "トイレは和式しかなかった。スロープがあって車いすでも入れた",
      ),
      { バリアフリー: "○", トイレ: "和式のみ" },
    );
    assert.deepEqual(logs, ["[SafeLink整理] 文にない項目を外しました：段差"]);
    assert.ok(!logs.join("").includes("スロープ")); // 報告の文はログに書かない
    logs.length = 0;
    assert.deepEqual(
      validateCandidate(
        '{"バリアフリー":"×","段差":"あり（3段）"}',
        "入口に階段が3段あって車いすはきつい",
      ),
      { バリアフリー: "×", 段差: "あり（3段）" },
    );
    assert.deepEqual(logs, []); // 外していないので、ログは出ない
    // 「トイレ」という言葉がなくても、「和式」が書いてあれば、トイレ：和式のみ は残る
    assert.deepEqual(validateCandidate('{"トイレ":"和式のみ"}', "和式しかなかった"), {
      トイレ: "和式のみ",
    });
    assert.deepEqual(logs, []);
    // 関係ない項目だけの答えは、全部外れて null（簡易ルールに戻る）
    assert.equal(validateCandidate('{"ペット":"不可"}', "夜は周りが暗い"), null);
    // 空の答え {} は、今までどおり {}
    assert.deepEqual(validateCandidate("{}", "夜は周りが暗い"), {});
  } finally {
    console.info = original;
  }
}
let calls = 0;
const fake = async (url, options) => {
  calls++;
  assert.equal(url, "https://api.prod.adaptionlabs.ai/api/v1/responses");
  assert.equal(options.headers.Authorization, "Bearer fake-test-only");
  const b = JSON.parse(options.body);
  assert.equal(b.model, HOSTED_MODEL);
  assert.equal(b.store, false);
  assert.equal(b.max_output_tokens, 192);
  return new Response(
    JSON.stringify({ status: "completed", model: HOSTED_MODEL, output_text: '{"段差":"なし"}' }),
  );
};
assert.equal(
  await requestHostedCandidate("段差なし", { enabled: false, apiKey: "fake-test-only" }, fake),
  null,
);
assert.equal(calls, 0);
assert.deepEqual(
  await requestHostedCandidate("段差なし", { enabled: true, apiKey: "fake-test-only" }, fake),
  { 段差: "なし" },
);
assert.equal(
  await requestHostedCandidate(
    "段差なし",
    { enabled: true, apiKey: "fake-test-only" },
    async () => new Response("", { status: 429 }),
  ),
  null,
);
assert.equal(
  await requestHostedCandidate(
    "段差なし",
    { enabled: true, apiKey: "fake-test-only" },
    async () =>
      new Response(
        JSON.stringify({ status: "incomplete", model: HOSTED_MODEL, output_text: "{}" }),
      ),
  ),
  null,
);
assert.equal(
  await requestHostedCandidate(
    "段差なし",
    { enabled: true, apiKey: "fake-test-only" },
    async () => {
      throw Error("network");
    },
  ),
  null,
);
console.log("All mocked tests passed; no real API call.");
