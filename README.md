# TOEFL単語帳 PWA

日本語 | [English](README.en.md)

TOEFL iBT 対策のために作った、**自分専用**の単語学習 PWA です。間隔反復でクイズを出し、単語を登録すると Claude が意味・例文・和訳を自動で作り、発音も聞けます。

> 利用者は自分1人で、新規登録は閉じています（デモ用アカウントはありません）。コードと設計を見てもらうための公開リポジトリです。

## スクリーンショット

画面はすべてサンプルデータで撮影したものです。

| 今日 | クイズ | 回答後 |
|---|---|---|
| <img src="docs/screenshots/today-mobile.png" width="240" alt="今日の画面"> | <img src="docs/screenshots/quiz-mobile.png" width="240" alt="4択クイズ"> | <img src="docs/screenshots/answer-mobile.png" width="240" alt="回答後の結果シート"> |

| 一覧 | 登録 |
|---|---|
| <img src="docs/screenshots/list.png" width="240" alt="単語一覧"> | <img src="docs/screenshots/register.png" width="240" alt="単語の登録"> |

PC では、クイズ・登録・一覧を1画面に並べます（つづりの訂正候補「もしかして」と、クイック登録で保存した「出てきた文」も見えます）。

<img src="docs/screenshots/desktop.png" alt="PC の画面">

## デモ動画

サンプルデータで録画したものです（音声なし）。青い丸はタップした位置です。

| スマホ（約28秒） | PC・キーボード操作（約20秒） |
|---|---|
| <img src="docs/demo/demo-mobile.gif" width="300" alt="スマホのデモ"> | <img src="docs/demo/demo-desktop.gif" width="560" alt="PC のデモ"> |
| クイズに答える（正解・不正解）→ 単語を3つ登録 → Claude が意味・例文を生成し、つづりの誤り recieve に「もしかして: receive？」→ 一覧 | 数字キーで選択、Enter で次へ → 登録すると生成中の表示を経て「もしかして」が出る |

高画質版（MP4）: [スマホ](docs/demo/demo-mobile.mp4) ・ [PC](docs/demo/demo-desktop.mp4)

## 主な機能

- **間隔反復クイズ**: 1・3・7・14・30日の間隔で復習。4択と自己採点、間違えた語はその回の最後にもう一度
- **自動生成**: 単語を登録すると、品詞・意味・例文・和訳を Claude（`claude-haiku-5-5`）がまとめて生成。つづりの間違いは「もしかして」で提案
- **発音**: 辞書の録音（Merriam-Webster → Free Dictionary）→ Google の合成音声 → 端末の読み上げ、の順に自動で切り替え
- **クイック登録**: Apple ショートカットから、選択した単語を1タップで登録（出てきた文も保存）
- **もう一度テスト**: 今日答えた語・苦手な語などを何度でも練習
- **CSV のインポート／エクスポート**
- **スマホと PC の UI を作り分け**: スマホは下部タブと全画面クイズ、PC は2カラムとキーボード操作
- **PWA**: ホーム画面に追加、オフライン起動、更新はユーザーが押したときだけ
- **ログイン**: メールのマジックリンクとパスキー

詳しい仕様は [SPEC.md](SPEC.md) にあります。

## 技術構成

| 役割 | 採用 |
|---|---|
| フロント | Vite + React + TypeScript、vite-plugin-pwa |
| DB・認証・ファイル | Supabase（Postgres、Auth、Storage） |
| API | Vercel のサーバーレス関数（`/api/enrich`、`/api/audio`、`/api/quick-add`） |
| 意味・例文の生成 | Anthropic API（`claude-haiku-5-5`、構造化出力） |
| 発音 | Merriam-Webster API、Free Dictionary API、Google Cloud Text-to-Speech |
| テスト | Vitest |

```mermaid
flowchart LR
  subgraph Client["端末"]
    PWA["PWA (React)"]
    SC["Apple ショートカット"]
  end
  subgraph Vercel["Vercel サーバーレス関数"]
    E["/api/enrich"]
    A["/api/audio"]
    Q["/api/quick-add"]
  end
  subgraph Supabase
    AUTH["Auth"]
    DB[("words (RLS)")]
    ST[("Storage: audio")]
    RPC["quick_add_* 関数"]
  end
  PWA -- "ログイン / 読み書き (RLS)" --> AUTH
  PWA --> DB
  PWA -- "セッション付き" --> E
  PWA -- "セッション付き" --> A
  SC -- "個人トークン" --> Q
  E -- "セッションを検証" --> AUTH
  A -- "セッションを検証" --> AUTH
  E --> Claude["Anthropic API"]
  A --> Dict["辞書 API"]
  A --> TTS["Google TTS"]
  A -- "合成音声を保存" --> ST
  Q --> RPC
  Q --> Claude
  RPC --> DB
```

## 設計上の工夫

### API キーをサーバー側だけに置く
Anthropic・Google・Merriam-Webster のキーは Vercel の環境変数にだけ置き、`VITE_` を付けません（付けるとブラウザ用のバンドルに入って公開されます）。ブラウザは自分のサーバーレス関数を呼ぶだけで、関数が Supabase のセッションを検証してから外部 API を呼びます。ログインしていない人が課金される API を使えないようにするためです。

### Row Level Security
`words` テーブルは RLS を有効にし、読み・書き・更新・削除のすべてを `user_id = auth.uid()` に限定しています。ブラウザに入っている anon キーが見えても、他人のデータには触れません。音声の Storage も、書き込みは自分の `<user_id>/` フォルダだけです。

### 音声のキャッシュ
合成した音声は「声・速度・文」の SHA-256 をファイル名にして Supabase Storage に保存し、同じ文は二度合成しません（Google への課金と待ち時間を減らします）。取得した音声 URL は端末の localStorage にも覚えます。辞書の録音が再生できない端末では、合成音声、端末の読み上げの順に切り替えます。

### 登録専用トークン
ショートカットに入れるトークンは、できることを「単語の登録」だけに絞っています。

- DB にはハッシュ（SHA-256）だけを保存し、表示は発行時の1回だけ。再発行で古いものは無効、設定画面から無効化も可能
- テーブルは RLS 有効・ポリシーなしで、API から直接は読み書きできず、`SECURITY DEFINER` の `quick_add_*` 関数だけが入口。読み出しや削除の手段はありません
- 1分30回の回数制限。有料の生成を呼ぶ前に、本人かどうかを確認します

## Claude Code を使った開発

このアプリは [Claude Code](https://claude.com/claude-code) と対話しながら作りました。先に仕様書（[SPEC.md](SPEC.md)）を書き、それをもとに、実装・テスト・リファクタリング・設計の見直しを Claude Code と進めています。

## 動かし方

```sh
npm install
cp .env.example .env.local   # 値を入れる
# Supabase の SQL Editor で supabase/schema.sql を実行
npm run dev                  # /api/* も開発サーバーが処理します
npm test
```

## ライセンス

All rights reserved.
