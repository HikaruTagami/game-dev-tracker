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
- localStorage（第3週で導入予定）
- Git / GitHub

## セットアップ

Node.js（LTS版）が入っている前提です。

```bash
npm install -D vite
npm run dev
```

表示されたURL（通常 `http://localhost:5173`）をブラウザで開きます。

## フォルダ構成

```
game-dev-tracker/
├── index.html        # 画面の骨組み
├── package.json
└── src/
    ├── main.js       # 起動・全体の組み立て（フォーム送信 → データ更新 → 再描画）
    ├── tasks.js      # タスクのデータ処理（画面には触れない）
    ├── ui.js         # 画面の描画（DOM操作）
    └── style.css     # 見た目
```

データの処理（`tasks.js`）と画面の表示（`ui.js`）を分けています。
後でReact版を作るときに、`tasks.js` をそのまま流用する想定です。

## 開発の進み具合

| 週 | 内容 | 状態 |
|---|---|---|
| 第1週 | 環境構築 | 完了 |
| 第2週 | 画面作りとタスク追加・一覧表示 | 完了 |
| 第3週 | 削除・編集・状態切替・localStorage保存 | 未着手 |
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
  createdAt: "2026-11-22T00:00:00.000Z"
}
```
