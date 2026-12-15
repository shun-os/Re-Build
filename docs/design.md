# SafeLink 設計書

作成：2026-12-15 15:20　熊谷駿介（案。チームで確認して更新する）

SafeLink は、Next.js の画面と Supabase のデータベースで動き、報告の整理だけをサーバー側の窓口（/api/parse-report）経由で AI に任せる構成です。AI が使えなくても簡易ルールに自動で切り替わるので、デモは止まりません。

関連：[企画書](plan.md)／[開発ルール](rules.md)／[画面案と動くモック](https://claude.ai/artifact/HCFUomvu9mi2YK6r7BkS39)（Claude のページ）

## 1. 範囲

| 区分 | 中身 |
| --- | --- |
| 今回作る（必須） | 避難所マップ、チェックインと報告、報告の整理（AI）、災害モード、オフライン表示 |
| 余裕があれば | 家族で共有、夜チャレンジ、危ない場所の報告、町内対抗ランキング、自治体向けCSV |
| 作らない | ネイティブアプリ、本物の警報の受信、本物の混雑データ、ユーザー登録（メール・パスワード） |

デモ地域は東京都新宿区周辺。警報と混雑はデモ用のボタンとサンプルで再現する。

## 2. 全体の構成

```mermaid
flowchart LR
  subgraph Phone["スマホのブラウザ（PWA）"]
    UI["Next.js の画面"]
    SW["Service Worker<br>避難所データを保存"]
    GEO["位置情報<br>端末の中だけで使う"]
  end
  subgraph Vercel["Vercel"]
    API["/api/parse-report<br>報告の整理の窓口"]
  end
  subgraph Supabase["Supabase"]
    DB[("PostgreSQL + PostGIS<br>shelters / checkins / reports")]
    AUTH["匿名ログイン"]
  end
  subgraph AI["AI（上から順に試す）"]
    A1["Adaption で学習したモデル"]
    A2["Adaption のホストモデル<br>＋例を見せる"]
    A3["簡易ルール<br>lib/parseReport.ts"]
  end
  UI --> SW
  UI --> GEO
  UI -- "避難所・報告の読み書き" --> DB
  UI --> AUTH
  UI -- "報告の文" --> API
  API --> A1
  API -. "使えない・3秒以内に返らない" .-> A2
  API -. "それも失敗" .-> A3
  API -- "整理した項目" --> UI
```

| 部品 | 使うもの | 選んだ理由 |
| --- | --- | --- |
| 画面 | Next.js 15（App Router）＋ TypeScript ＋ Tailwind CSS 4 | 慣れていて、画面とサーバーの窓口を1つのプロジェクトで作れる |
| 地図 | Leaflet ＋ OpenStreetMap | 無料で API キーがいらない |
| データ | Supabase（PostgreSQL ＋ PostGIS） | 「近い順」の計算をデータベースでできる。匿名ログインがすぐ使える |
| オフライン | Service Worker | 電波がなくても避難所の一覧を出すため |
| AI の窓口 | Next.js の Route Handler（/api/parse-report） | API キーを画面側に出さないため |
| 公開 | Vercel | GitHub に入れると自動で公開される |

## 3. 画面の設計

### 3.1 画面一覧

| 画面 | パス | 中身 |
| --- | --- | --- |
| ホーム（地図） | / | 地図、近くの避難所リスト、スタンプの数、災害モードのボタン（デモ） |
| 避難所カード | /shelters/[id] | 集まった項目、みんなの一言、チェックインのボタン |
| チェックイン | /shelters/[id]/checkin | スタンプの演出、一言報告、AI が整理したタグ |
| スタンプ帳 | /stamps | 集めたスタンプの一覧 |
| 災害モード | /emergency | 条件（車いす・ペット・高齢者）、第1・第2候補と理由 |

### 3.2 画面の流れ

```mermaid
flowchart TD
  H["ホーム（地図）"] -->|"避難所を選ぶ"| C["避難所カード"]
  C -->|"200m以内でチェックイン"| K["チェックイン<br>スタンプ＋一言報告"]
  K -->|"報告する"| C
  H --> S["スタンプ帳"]
  H -->|"警報（デモはボタン）"| E["災害モード"]
  C -->|"警報"| E
  K -->|"警報"| E
  E -->|"平時にもどる（デモ）"| H
```

- 災害モードには、どの画面からでも切り替わる。
- 見た目は B（ミニマル）と C（スタンプ帳）のどちらかを 12/15 の話し合いで決める。部品の形と配置は共通にし、色と文字だけを切り替える（Tailwind の設定にまとめる）。

## 4. データの設計（Supabase）

### 4.1 テーブル

```mermaid
erDiagram
  shelters ||--o{ checkins : "スタンプ"
  shelters ||--o{ reports : "一言報告"
  shelters {
    text id PK "例：shinjuku-hanazono-es"
    text name
    text kind "shelter / wide"
    text address
    geography location "PostGIS の点"
    text source "国土地理院"
  }
  checkins {
    uuid id PK
    uuid user_id "匿名ログインのID"
    text shelter_id FK
    timestamptz created_at
  }
  reports {
    uuid id PK
    uuid user_id
    text shelter_id FK
    text body "一言の原文"
    jsonb items "整理した項目"
    text parser "adaption / hosted / rule"
    boolean is_sample "デモ用のサンプルか"
    timestamptz created_at
  }
```

- `checkins` は「同じ人・同じ避難所で1回だけ」にする（user_id と shelter_id の組み合わせを一意にする）。
- 位置情報はどのテーブルにも保存しない。チェックインできるか（200m以内か）の判定は端末の中で行う。
- 今の lib/shelters.ts は名前を ID にしている。データベースに移すときは、名前が同じ避難所がほかの区にもあるので、区のコードと組み合わせた ID にする（案）。

### 4.2 避難所ごとのまとめ（ビュー）

`shelter_summary` ビューで、項目ごとに一番新しい報告の値と、報告の件数を出す。カードと災害モードはこのビューを読む。

### 4.3 アクセスの決まり（RLS）

| テーブル | 読む | 書く |
| --- | --- | --- |
| shelters | だれでも | 管理者だけ（データの取り込み） |
| checkins | 自分の分だけ | 自分の分だけ追加できる |
| reports | だれでも（user_id は出さない） | ログイン中の人が追加だけできる。編集・削除は不可 |

### 4.4 近い順の検索

PostGIS の関数 `nearby_shelters(lat, lng, limit)` を作り、画面から RPC で呼ぶ。位置は検索のときに渡すだけで、保存しない。

## 5. 報告の整理（AI）

### 5.1 項目

| 項目 | 値 | 状態 |
| --- | --- | --- |
| バリアフリー | ○／×／不明 | 決定 |
| 段差 | なし／あり／あり（N段） | 決定 |
| トイレ | 洋式あり／和式のみ／和式あり／多目的あり | 決定 |
| ペット | 可／不可／不明 | 決定 |
| 夜の明るさ | 明るい／暗い | 決定 |
| 入口 | 東門・正門など、文に書かれた言葉 | 決定 |
| エレベーター | あり／なし／不明 | 案（12/15 に決める） |

文に書かれていない項目は出さない。

### 5.2 窓口 /api/parse-report

- 入力：`{ "text": "正門に階段が3段。車いすだときつい" }`（最大200文字）
- 出力：`{ "items": { "バリアフリー": "×", "段差": "あり（3段）" }, "parser": "adaption" }`
- AI の返事は、決めた項目と値の形かを必ず確かめる（例：zod で検証）。形が違えば次の方法に切り替える。
- 1つの方法に3秒以内に返事がなければ、次の方法に切り替える。最後は簡易ルールなので、必ず何かを返す。
- API キーは Vercel の環境変数（.env.example の名前）に置く。

### 5.3 AI を切り替えられる形

```ts
// lib/reportParser.ts（案）
export type Parser = {
  name: "adaption" | "hosted" | "rule";
  parse: (text: string) => Promise<ReportItems>;
};
```

上から順に試す配列にしておくので、Adaption の学習が間に合わなくても、配列から外すだけで動く。

### 5.4 正解率の測り方

- 学習データのうち約50件を、学習に使わないテスト用に分ける（data/adaption/test.csv）。
- 項目ごとに「正しく取り出せた割合」を、簡易ルールと AI で比べる。結果は発表で使う。

## 6. 災害モードの候補の決め方

1. 現在地から近い避難所を20件まで取る
2. 距離（メートル）を点数のもとにする（小さいほど良い）
3. 条件に合わせて点数を足し引きする

| 条件 | 報告が「合う」 | 報告が「合わない」 | 報告なし |
| --- | --- | --- | --- |
| 車いす | バリアフリー○：−300 | バリアフリー×：+2000 | 0（理由に「まだ報告なし」と出す） |
| ペット | ペット可：−250 | ペット不可：+1500 | 0（同上） |
| 高齢者 | 洋式・多目的トイレ：−200 | 和式のみ：+600 | 0 |
| 大規模な火事 | 広域避難場所：−400 | なし | 0 |

4. 点数が小さい順に第1・第2候補を出し、点数を動かした理由をすべて画面に出す

- 点数の数字は仮。12/18 の話し合いで、デモで自然な順になるか確かめて調整する。
- どんなに点数が悪くても候補から消さない。「混んでいても、危険なら近くの避難所へ」を常に表示する。
- 計算は lib/emergency.ts の1つの関数にまとめ、テストを書く。

## 7. オフライン

- 避難所データ（新宿区分）を JSON にして、最初に開いたときに Service Worker で端末に保存する。
- 電波がないときは、保存したデータと端末の中の計算（lib/geo.ts）で近い順と候補を出す。報告の送信は電波が戻るまで待つ。
- 画面に「電波なしでも表示中」と出す。

## 8. 位置情報とプライバシー

- 位置情報はブラウザの Geolocation API で取り、端末の中だけで使う。サーバーには近い順の検索のときに渡すだけで、保存しない。
- 報告とチェックインには、避難所の ID と匿名の ID だけを保存する。
- デモでは、地図をタップして現在地を動かせるモードを用意する（会場で歩けないため）。

## 9. フォルダ構成

```
app/
  page.tsx                  ホーム（地図）
  shelters/[id]/page.tsx    避難所カード
  shelters/[id]/checkin/    チェックイン
  stamps/page.tsx           スタンプ帳
  emergency/page.tsx        災害モード
  api/parse-report/route.ts 報告の整理の窓口
components/                 地図、カード、スタンプなどの部品
lib/
  geo.ts                    距離と徒歩の時間（作成済み）
  shelters.ts               避難所の型とCSVの読み取り（作成済み）
  loadShelters.ts           サーバー側でCSVを読む（作成済み）
  parseReport.ts            簡易ルール（作成済み）
  reportParser.ts           AI の切り替え（これから）
  emergency.ts              災害モードの候補の計算（これから）
data/
  shelters_shinjuku_sample.csv
  adaption/                 学習データとテストデータ
supabase/migrations/        テーブルと関数の定義（これから）
```

## 10. 環境変数

| 名前 | 用途 | 置き場所 |
| --- | --- | --- |
| NEXT_PUBLIC_SUPABASE_URL | Supabase の場所 | .env.local、Vercel |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | 画面から使う公開用のキー | .env.local、Vercel |
| ADAPTION_MODEL_ENDPOINT | 学習したモデルの呼び出し先（運営に確認中） | サーバー側だけ |
| ADAPTION_API_KEY | Adaption のキー | サーバー側だけ |
| LLM_API_KEY | 予備の AI のキー | サーバー側だけ |

## 11. テストと確認

| 対象 | 方法 |
| --- | --- |
| lib/geo.ts、lib/emergency.ts、lib/parseReport.ts | 単体テスト（Vitest を入れる案） |
| AI の正解率 | テスト用50件で、簡易ルールと比べる |
| 画面 | iPhone の幅（390px）でデモの流れを毎晩1回通す |
| 防災の約束 | 災害モードに「避難しないで」が出ないこと、警告文が常に出ることを目で確認 |

## 12. まだ決まっていないこと

- [ ] Adaption で学習したモデルを API で呼べるか（運営に確認中）
- [ ] 報告の項目に「エレベーター」を足すか
- [ ] 見た目を B（ミニマル）と C（スタンプ帳）のどちらにするか
- [ ] 避難所の ID の付け方（区のコード＋名前など）
- [ ] 災害モードの点数の数字
- [ ] Service Worker を自分で書くか、ライブラリ（Serwist など）を使うか
