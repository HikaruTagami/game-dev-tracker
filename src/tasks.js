// tasks.js
// タスクの「データ」に関する処理だけを書くファイルです。
// 画面（DOM）や localStorage には一切触れません。
// こうしておくと、後でReact版を作るときもそのまま使い回せます。
//
// ここにある関数は、どれも元の配列を書き換えず「新しい配列」を返します。
// （push や splice を使わず、map / filter / スプレッド構文 [...] を使うのがポイントです）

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

// タイトルの最大文字数（index.html の maxlength と同じ値にしておく）
export const TITLE_MAX_LENGTH = 100;

// value から label を探して返します。見つからなければ value をそのまま返します。
export function getLabel(options, value) {
  const found = options.find((option) => option.value === value);
  return found ? found.label : value;
}

// value が options の中にある（正しい値）かどうかを調べます。
function isValidValue(options, value) {
  return options.some((option) => option.value === value);
}

// "2026-12-01" のような日付として正しい文字列かどうかを調べます。
function isDateString(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

// "2026-12-01T00:00:00.000Z" のような日時として読める文字列かどうかを調べます。
function isDateTimeString(value) {
  return typeof value === "string" && value !== "" && !Number.isNaN(Date.parse(value));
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
    completedAt: "", // 完了にした日時（完了でないときは空文字）
  };
}

// 入力内容をチェックします。問題があればエラーメッセージ、なければ空文字を返します。
export function validateInput(input) {
  const title = input.title.trim();
  if (title === "") {
    return "タイトルを入力してください。";
  }
  if (title.length > TITLE_MAX_LENGTH) {
    return `タイトルは${TITLE_MAX_LENGTH}文字以内で入力してください。`;
  }
  return "";
}

// 配列 tasks に task を加えた「新しい配列」を返します。
export function addTask(tasks, task) {
  return [...tasks, task];
}

// ---- 検索・更新・削除 ----

// id に一致するタスクが配列の何番目にあるかを返します。なければ -1 です。
export function findTaskIndex(tasks, id) {
  return tasks.findIndex((task) => task.id === id);
}

// id に一致するタスクの内容を changes で上書きした「新しい配列」を返します。
// 例：updateTask(tasks, id, { title: "新しい名前", priority: "high" })
export function updateTask(tasks, id, changes) {
  return tasks.map((task) => {
    if (task.id !== id) {
      return task; // 関係ないタスクはそのまま
    }

    // id と createdAt は変えられないようにして、changes を重ねる
    const updated = { ...task, ...changes, id: task.id, createdAt: task.createdAt };

    if ("title" in changes) {
      updated.title = changes.title.trim();
    }

    // 状態が変わったときは、完了日時も合わせて更新する
    if ("status" in changes && changes.status !== task.status) {
      updated.completedAt = changes.status === "done" ? new Date().toISOString() : "";
    }

    return updated;
  });
}

// 完了⇔未完了を切り替えます。
// 完了から戻すときは「作業中」にします（一度完了にした＝手をつけたことがあるため）。
export function toggleDone(tasks, id) {
  const index = findTaskIndex(tasks, id);
  if (index === -1) {
    return tasks;
  }
  const nextStatus = tasks[index].status === "done" ? "doing" : "done";
  return updateTask(tasks, id, { status: nextStatus });
}

// id に一致するタスクを取り除いた「新しい配列」を返します。
export function deleteTask(tasks, id) {
  return tasks.filter((task) => task.id !== id);
}

// 「元に戻す」用：task を index 番目に差し込んだ「新しい配列」を返します。
// index が範囲の外でも、先頭か末尾に収まるようにします。
export function insertTaskAt(tasks, task, index) {
  const position = Math.min(Math.max(index, 0), tasks.length);
  return [...tasks.slice(0, position), task, ...tasks.slice(position)];
}

// ---- 保存データの安全な読み込み ----

// 保存されていたデータ（localStorage の中身）を、安全なタスクの配列に整えます。
// 手で書き換えられたり、古い形式だったりしても、アプリが壊れないようにするための関数です。
// - 正しくない値は、初期値（カテゴリーは「その他」、優先度は「中」など）に直す
// - タイトルがないデータは捨てる
// - id が重なっていたら、新しい id をつける
export function sanitizeTasks(rawList) {
  const usedIds = new Set();
  const result = [];

  for (const raw of rawList) {
    const task = normalizeTask(raw);
    if (task === null) {
      continue;
    }
    if (usedIds.has(task.id)) {
      task.id = crypto.randomUUID();
    }
    usedIds.add(task.id);
    result.push(task);
  }

  return result;
}

// 1件分のデータを整えます。使えないデータなら null を返します。
function normalizeTask(raw) {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }

  const title = typeof raw.title === "string" ? raw.title.trim().slice(0, TITLE_MAX_LENGTH) : "";
  if (title === "") {
    return null;
  }

  const status = isValidValue(STATUSES, raw.status) ? raw.status : "todo";

  return {
    id: typeof raw.id === "string" && raw.id !== "" ? raw.id : crypto.randomUUID(),
    title,
    category: isValidValue(CATEGORIES, raw.category) ? raw.category : "other",
    priority: isValidValue(PRIORITIES, raw.priority) ? raw.priority : "medium",
    status,
    dueDate: isDateString(raw.dueDate) ? raw.dueDate : "",
    createdAt: isDateTimeString(raw.createdAt) ? raw.createdAt : new Date().toISOString(),
    completedAt: status === "done" && isDateTimeString(raw.completedAt) ? raw.completedAt : "",
  };
}

// ---- 期限切れの判定 ----

// 今日の日付を "YYYY-MM-DD" の文字列で返します（パソコンの時刻＝日本時間で数える）。
// toISOString() は世界標準時（UTC）になり、朝9時前に「昨日」になってしまうので使いません。
export function getTodayString(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// 期限切れかどうか：「完了していない」かつ「期限が今日より前」。
// "2026-12-10" のような日付の文字列は、そのまま < で比べると日付の前後がわかります。
export function isOverdue(task, today) {
  return task.status !== "done" && task.dueDate !== "" && task.dueDate < today;
}

// 期限切れのタスクが何件あるかを数えます。
export function countOverdue(tasks, today) {
  return tasks.filter((task) => isOverdue(task, today)).length;
}

// 2つの日付（"YYYY-MM-DD"）の間が何日かを返します。例：daysBetween("2026-12-10", "2026-12-11") → 1
export function daysBetween(from, to) {
  const toUtc = (text) => {
    const [year, month, day] = text.split("-").map(Number);
    return Date.UTC(year, month - 1, day);
  };
  return Math.round((toUtc(to) - toUtc(from)) / 86400000);
}

// ---- 絞り込みと並べ替え ----
// 「表示の条件（view）」をオブジェクトで持ち、タスクの配列から「見せるタスク」を作ります。
// 元の配列は書き換えません（保存するデータと、表示するデータは別物です）。

export const SORTS = [
  { value: "created", label: "追加した順" },
  { value: "created-desc", label: "新しい順" },
  { value: "due", label: "期限が近い順" },
  { value: "priority", label: "優先度が高い順" },
];

// 何も絞り込んでいない、初期状態の条件
export const DEFAULT_VIEW = {
  status: "all", // "all" か、STATUSES の value
  category: "all", // "all" か、CATEGORIES の value
  keyword: "", // タイトルに含まれる文字
  hideDone: false, // 完了したタスクを隠すか
  overdueOnly: false, // 期限切れだけを見るか
  sort: "created",
};

// 絞り込みが1つでも効いているか（並べ替えは含めない）
export function isViewFiltered(view) {
  return (
    view.status !== "all" ||
    view.category !== "all" ||
    view.keyword.trim() !== "" ||
    view.hideDone ||
    view.overdueOnly
  );
}

// 条件に合うタスクだけを残します。
export function filterTasks(tasks, view, today) {
  const keyword = view.keyword.trim().toLowerCase();

  return tasks.filter((task) => {
    if (view.status !== "all" && task.status !== view.status) return false;
    if (view.category !== "all" && task.category !== view.category) return false;
    if (view.hideDone && task.status === "done") return false;
    if (view.overdueOnly && !isOverdue(task, today)) return false;
    if (keyword !== "" && !task.title.toLowerCase().includes(keyword)) return false;
    return true;
  });
}

// 優先度を並べ替え用の数字にします（小さいほど上に来る）
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

// 並べ替えた新しい配列を返します。
// Array.sort は元の配列を書き換えてしまうので、先に [...tasks] でコピーします。
// 同じ順位のタスクどうしは、元の順番（追加した順）のままになります。
export function sortTasks(tasks, sortKey) {
  const copy = [...tasks];

  switch (sortKey) {
    case "created-desc":
      return copy.reverse();
    case "due":
      // 期限がないタスクは、いちばん後ろへ
      return copy.sort((a, b) => {
        if (a.dueDate === b.dueDate) return 0;
        if (a.dueDate === "") return 1;
        if (b.dueDate === "") return -1;
        return a.dueDate < b.dueDate ? -1 : 1;
      });
    case "priority":
      return copy.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
    default:
      return copy; // "created"：追加した順
  }
}

// 絞り込み → 並べ替え をまとめて行います。画面に見せるタスクは、これで作ります。
export function applyView(tasks, view, today) {
  return sortTasks(filterTasks(tasks, view, today), view.sort);
}
