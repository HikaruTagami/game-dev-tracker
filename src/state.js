// 画面全体で共有する状態と、小さな道具。ほかのファイルは、ここを読み書きする。
// 機能どうしが直接呼び合わないように、離れた機能への呼び出しは hooks を通す。

import { DEFAULT_VIEW } from "./tasks.js";
import { loadTasks } from "./storage.js";
import { loadNotes } from "./notes.js";

export const $ = (selector) => document.querySelector(selector);

export const app = {
  tasks: loadTasks(),
  view: { ...DEFAULT_VIEW }, // タスクタブの絞り込み・並べ替え（保存しない）
  nodeHideDone: false, // 場面の詳細で「完了を隠す」
  editingId: null,
  notes: loadNotes(),
  designs: [],
  storyRows: [], // ストーリーの本文（共有側。行がない項目は data.js の初期の文章）
  proposals: [], // ストーリーの変更案
  owner: false, // 作者（本文を直接編集でき、変更案を採用・却下できる人）
  cloud: null, // 共有サービスとの接続（設定がなければ null）
  session: null, // ログイン中なら共有モード。null ならこの端末だけ
};

// 後から中身が入る呼び出し口（循環した読み込みを避けるため）
export const hooks = {
  pullAll: () => {},
};

// 別のタブとの連絡（共有を使わないときの、画像の同期）
export const channel = "BroadcastChannel" in window ? new BroadcastChannel("game-dev-tracker") : null;
