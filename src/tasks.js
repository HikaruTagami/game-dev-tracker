// tasks.js
// タスクの「データ」に関する処理だけを書くファイルです。
// 画面（DOM）には一切触れません。こうしておくと、後でReact版を作るときもそのまま使い回せます。

// ---- 選択肢の定義 ----
// value はデータとして保存する値、label は画面に表示する文字です。

export const CATEGORIES = [
  { value: "programming", label: "プログラミング" },
  { value: "design", label: "デザイン" },
  { value: "sound", label: "サウンド" },
  { value: "planning", label: "企画" },
  { value: "testing", label: "テスト" },
  { value: "other", label: "その他" },
];

export const PRIORITIES = [
  { value: "high", label: "高" },
  { value: "medium", label: "中" },
  { value: "low", label: "低" },
];

export const STATUSES = [
  { value: "todo", label: "未着手" },
  { value: "doing", label: "作業中" },
  { value: "done", label: "完了" },
];

// value から label を探して返します。見つからなければ value をそのまま返します。
export function getLabel(options, value) {
  const found = options.find((option) => option.value === value);
  return found ? found.label : value;
}

// ---- タスクの作成と追加 ----

// フォームの入力内容（input）から、タスク1件分のオブジェクトを作ります。
export function createTask(input) {
  return {
    id: crypto.randomUUID(), // 他と重ならない一意のID
    title: input.title.trim(), // 前後の空白は取り除く
    category: input.category,
    priority: input.priority,
    status: "todo", // 追加した直後は「未着手」
    dueDate: input.dueDate || "", // 期限は任意（未入力なら空文字）
    createdAt: new Date().toISOString(),
  };
}

// 入力内容をチェックします。問題があればエラーメッセージ、なければ空文字を返します。
export function validateInput(input) {
  if (input.title.trim() === "") {
    return "タイトルを入力してください。";
  }
  return "";
}

// 配列 tasks に task を加えた「新しい配列」を返します。
// 元の配列を直接書き換えない（push しない）のがポイントです。
export function addTask(tasks, task) {
  return [...tasks, task];
}
