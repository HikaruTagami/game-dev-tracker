# Game Dev Tracker

Unityで個人制作しているゲームの進捗を管理するWebアプリです。
JavaScript（フレームワークなし）の学習と、ポートフォリオ作成を兼ねて開発しています。

## 目的

1. JavaScriptを基礎から学ぶ
2. 自分のゲーム開発に使える管理アプリを作る
3. 就職活動で紹介できるポートフォリオにする

## 使用技術

- HTML / CSS / JavaScript（フレームワークなし）
- Vite
- localStorage
- Git / GitHub

## セットアップ

Node.js（LTS版）が入っている前提です。

```bash
npm install
npm run dev
```

表示されたURL（通常 `http://localhost:5173`）をブラウザで開きます。

## できること

- タスクの追加（タイトル・カテゴリー・優先度・期限）
- タスクの編集（編集ダイアログ）と削除（「元に戻す」つき）
- 完了チェック、状態（未着手・作業中・完了）の切り替え
- データの自動保存（ブラウザの localStorage）。再読み込みしても消えない
- 別のタブで変更しても、もう片方のタブに反映される
- 小さな動き：ボタンの押し込み、完了チェックのアニメーション、トースト通知、入力ミスのシェイク（OSの「動きを減らす」設定を尊重）

## フォルダ構成

```
game-dev-tracker/
├── index.html        # 画面の骨組み（追加フォーム・一覧・編集ダイアログ）
├── package.json
└── src/
    ├── main.js       # 起動・全体の組み立て（操作を受け取る → データ更新 → 保存 → 再描画）
    ├── tasks.js      # タスクのデータ処理（画面にも localStorage にも触れない）
    ├── storage.js    # localStorage の読み書き（壊れたデータへの対策つき）
    ├── ui.js         # 画面の描画（DOM操作）
    └── style.css     # 見た目
```

データの処理（`tasks.js`）と画面の表示（`ui.js`）を分けています。
後でReact版を作るときに、`tasks.js` と `storage.js` をそのまま流用する想定です。

## 設計のポイント

- **元の配列を書き換えない**：`tasks.js` の関数は、`map` / `filter` / スプレッド構文で「新しい配列」を返します。
- **イベント委譲**：一覧のボタンは1つずつ監視せず、`ul` 全体で受け取り、`data-action` で処理を振り分けます。
- **安全な表示**：ユーザーが入力した文字は `textContent` で入れ、HTMLとして解釈させません。
- **壊れた保存データへの対策**：`sanitizeTasks` で値を検査し、直せないデータは捨てます。読み込めなかったデータは別のキーにバックアップします。

## 開発の進み具合

| 週 | 内容 | 状態 |
|---|---|---|
| 第1週 | 環境構築 | 完了 |
| 第2週 | 画面作りとタスク追加・一覧表示 | 完了 |
| 第3週 | 削除・編集・状態切替・localStorage保存 | 完了 |
| 第4週 | カテゴリー・優先度・期限の絞り込み・並べ替え | 未着手 |
| 第5週 | 進捗率グラフ | 未着手 |
| 第6週 | 仕上げと公開 | 未着手 |
| 第7週以降 | React版の作り直し | 未着手 |

## タスクのデータ構造

```js
{
  id: "一意のID",
  title: "敵AIの実装",
  category: "programming",   // programming / design / sound / planning / testing / other
  priority: "high",          // high / medium / low
  status: "todo",            // todo / doing / done
  dueDate: "2026-12-01",     // 任意（未入力なら空文字）
  createdAt: "2026-11-22T00:00:00.000Z",
  completedAt: ""            // 完了にした日時（完了でないときは空文字）
}
```

localStorage には、キー `game-dev-tracker:tasks` で `{ version: 1, tasks: [...] }` の形で保存します。
