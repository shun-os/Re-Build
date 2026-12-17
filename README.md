# SafeLink

ふだんは避難所をめぐるゲームで避難所の「使いやすさ」の情報を集め、災害時は同じ画面が避難ナビに変わるWebアプリです。第2回 ShipLab Hackathon（テーマ：2026）の作品として開発しています。

## 動かし方

```bash
npm install
cp .env.example .env.local   # 必要なキーを .env.local に書く（Gitには入れない）
npm run dev                   # http://localhost:3000
```

試作版（HTML1枚）は `docs/demo/index.html` をブラウザで開くと動きます。

## フォルダ

| フォルダ    | 中身                                                |
| ----------- | --------------------------------------------------- |
| app/        | 画面                                                |
| components/ | 画面の部品                                          |
| lib/        | 計算・データ取得。報告の整理は `lib/parseReport.ts` |
| data/       | 避難所データ、Adaptionの学習データ                  |
| docs/       | 企画書、ルール、設計書、試作版（GitHub Pages）      |
| public/     | コインの絵、オフライン用の Service Worker           |
| scripts/    | 学習データのチェック                                |

## 開発のルール（要点）

- main に直接 push しない。ブランチを切ってプルリクエストを出す
- ブランチ名：feature/◯◯、fix/◯◯、design/◯◯、data/◯◯
- コミット：`feat: 避難所の一覧を表示` のように「種類: 内容」を日本語で（種類は feat / fix / design / data / docs）
- 自動チェック（Lint・整形・ビルド）が通ったらマージしてOK
- APIキーは `.env.local` に書き、Gitやチャットに貼らない
- AIで作ったコードも、自分で説明できるものだけマージする

詳しいルールは [docs/rules.md](docs/rules.md)、企画は [docs/plan.md](docs/plan.md) を見てください。デモと資料は https://shun-os.github.io/Re-Build/ でも見られます。

## データの出典

避難所の位置：国土地理院「指定緊急避難場所・指定避難所データ」をもとに作成（新宿区ととなりの7区）。最新でない場合や、載っていない場合があります。詳しくは各区に確認してください。
