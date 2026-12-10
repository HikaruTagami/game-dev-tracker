// main.js
// アプリの起動と、全体の組み立てを担当するファイルです。
// 「操作を受け取る → データを更新 → 保存 → 画面を描き直す」という流れをつなぎます。

import "./style.css";
import {
  CATEGORIES,
  DEFAULT_VIEW,
  PRIORITIES,
  SORTS,
  STATUSES,
  addTask,
  applyView,
  countOverdue,
  createTask,
  deleteTask,
  findTaskIndex,
  getTodayString,
  insertTaskAt,
  isViewFiltered,
  toggleDone,
  updateTask,
  validateInput,
} from "./tasks.js";
import { STORAGE_KEY, loadTasks, saveTasks } from "./storage.js";
import { computeStats } from "./stats.js";
import { renderCharts } from "./charts.js";
import {
  closeEditDialog,
  fillSelect,
  focusTaskAction,
  openEditDialog,
  readEditForm,
  readToolbar,
  renderHero,
  renderOverdueBadge,
  renderTaskList,
  shake,
  showEditError,
  showFormError,
  showToast,
  writeToolbar,
} from "./ui.js";

// アプリが持っているタスクの一覧。起動したときに、保存されているデータを読み込みます。
let tasks = loadTasks();

// いま編集中のタスクの id（編集していないときは null）
let editingId = null;

// 一覧の「表示の条件」（絞り込み・並べ替え）。保存はしない、画面だけの状態です。
let view = { ...DEFAULT_VIEW };

// ---- 画面の部品を取得 ----

const form = document.querySelector("#task-form");
const titleInput = document.querySelector("#task-title");
const categorySelect = document.querySelector("#task-category");
const prioritySelect = document.querySelector("#task-priority");
const dueInput = document.querySelector("#task-due");

const list = document.querySelector("#task-list");

const editDialog = document.querySelector("#edit-dialog");
const editForm = document.querySelector("#edit-form");
const editTitleInput = document.querySelector("#edit-title");
const editCancelButton = document.querySelector("#edit-cancel");

// ---- 選択肢のセット ----

fillSelect(categorySelect, CATEGORIES);
fillSelect(prioritySelect, PRIORITIES);
prioritySelect.value = "medium"; // 優先度の初期値は「中」

// 絞り込み用の選択肢には、先頭に「すべて」を足す
const ALL = { value: "all", label: "すべて" };
fillSelect(document.querySelector("#filter-status"), [ALL, ...STATUSES]);
fillSelect(document.querySelector("#filter-category"), [ALL, ...CATEGORIES]);
fillSelect(document.querySelector("#sort-select"), SORTS);

fillSelect(document.querySelector("#edit-category"), CATEGORIES);
fillSelect(document.querySelector("#edit-priority"), PRIORITIES);
fillSelect(document.querySelector("#edit-status"), STATUSES);

// ---- 共通の処理 ----

// 画面を描き直します。「全タスク → 絞り込み・並べ替え → 表示」の順に進みます。
// 期限切れの判定は今日の日付で変わるので、描き直すたびに今日を調べ直します。
function render(flash = {}) {
  const today = getTodayString();
  renderTaskList(applyView(tasks, view, today), {
    flash,
    today,
    totalCount: tasks.length,
    isFiltered: isViewFiltered(view),
  });
  // 通知バッジは、絞り込みに関係なく「全タスクのうちの期限切れ」を数える
  renderOverdueBadge(countOverdue(tasks, today), view.overdueOnly);

  // 進捗ゲージとグラフも、絞り込みに関係なく「全タスク」で集計する
  const stats = computeStats(tasks, today);
  renderHero(stats);
  renderCharts(stats);
}

// タスクの一覧を新しい内容に置き換えて、保存して、画面を描き直します。
// 保存できたら true、できなかったら false を返します。
function commit(nextTasks, flash) {
  tasks = nextTasks;
  const saved = saveTasks(tasks);
  render(flash);
  if (!saved) {
    showToast("保存できませんでした。ブラウザの設定を確認してください。");
  }
  return saved;
}

// ---- タスクの追加 ----

form.addEventListener("submit", (event) => {
  event.preventDefault(); // ページの再読み込みを止める

  const input = {
    title: titleInput.value,
    category: categorySelect.value,
    priority: prioritySelect.value,
    dueDate: dueInput.value,
  };

  const errorMessage = validateInput(input);
  if (errorMessage !== "") {
    showFormError(errorMessage);
    shake(titleInput);
    titleInput.focus();
    return;
  }

  showFormError("");
  const task = createTask(input);
  if (commit(addTask(tasks, task), { id: task.id, kind: "added" })) {
    // 絞り込み中だと、追加したタスクが見えないことがあるので、そのときは理由を伝える
    const isVisible = applyView(tasks, view, getTodayString()).some((item) => item.id === task.id);
    showToast(isVisible ? "タスクを追加しました" : "追加しました（いまの絞り込みでは表示されません）");
  }

  // 次の入力に備えて、タイトルと期限だけを空にする
  titleInput.value = "";
  dueInput.value = "";
  titleInput.focus();
});

// ---- 一覧の中の操作（完了チェック・状態の変更・編集・削除） ----
// ボタンを1つずつ監視せず、一覧（ul）全体で操作を受け取ります（イベント委譲）。
// こうしておくと、タスクが増えても、描き直しても、そのまま動きます。

list.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  const item = event.target.closest(".task-item");
  if (!button || !item) {
    return;
  }

  const id = item.dataset.id;
  switch (button.dataset.action) {
    case "toggle-done":
      handleToggleDone(id);
      break;
    case "edit":
      handleEdit(id);
      break;
    case "delete":
      handleDelete(id);
      break;
  }
});

list.addEventListener("change", (event) => {
  const select = event.target.closest('select[data-action="status"]');
  const item = event.target.closest(".task-item");
  if (!select || !item) {
    return;
  }
  handleStatusChange(item.dataset.id, select.value);
});

// 完了⇔未完了の切り替え
function handleToggleDone(id) {
  const index = findTaskIndex(tasks, id);
  if (index === -1) {
    return;
  }
  const becameDone = tasks[index].status !== "done";
  commit(toggleDone(tasks, id), becameDone ? { id, kind: "completed" } : {});
  focusTaskAction(id, "toggle-done");
}

// 状態（未着手・作業中・完了）の変更
function handleStatusChange(id, status) {
  const index = findTaskIndex(tasks, id);
  if (index === -1) {
    return;
  }
  const becameDone = status === "done" && tasks[index].status !== "done";
  commit(updateTask(tasks, id, { status }), becameDone ? { id, kind: "completed" } : {});
  focusTaskAction(id, "status");
}

// 削除。確認ダイアログではなく、「元に戻す」ボタンつきのトーストで知らせます。
// 元に戻せるのは、直前に削除した1件だけです。
function handleDelete(id) {
  const index = findTaskIndex(tasks, id);
  if (index === -1) {
    return;
  }
  const removed = tasks[index];

  const saved = commit(deleteTask(tasks, id));
  if (!saved) {
    return;
  }

  showToast("タスクを削除しました", {
    actionLabel: "元に戻す",
    onAction: () => {
      // 元の位置に差し込む
      if (commit(insertTaskAt(tasks, removed, index), { id: removed.id, kind: "added" })) {
        showToast("元に戻しました");
      }
    },
  });
}

// ---- 編集ダイアログ ----

function handleEdit(id) {
  const index = findTaskIndex(tasks, id);
  if (index === -1) {
    return;
  }
  editingId = id;
  openEditDialog(tasks[index]);
}

editForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (editingId === null) {
    return;
  }

  const id = editingId;
  const index = findTaskIndex(tasks, id);
  if (index === -1) {
    // 編集中に、別のタブで削除された場合など
    closeEditDialog();
    showToast("このタスクは見つかりませんでした");
    return;
  }

  const input = readEditForm();
  const errorMessage = validateInput(input);
  if (errorMessage !== "") {
    showEditError(errorMessage);
    shake(editTitleInput);
    editTitleInput.focus();
    return;
  }

  const becameDone = input.status === "done" && tasks[index].status !== "done";
  closeEditDialog();
  if (commit(updateTask(tasks, id, input), becameDone ? { id, kind: "completed" } : {})) {
    showToast("タスクを更新しました");
  }
  focusTaskAction(id, "edit");
});

editCancelButton.addEventListener("click", closeEditDialog);

// どんな閉じ方（キャンセル・Escキー・保存）でも、編集中の印を消す
editDialog.addEventListener("close", () => {
  editingId = null;
});

// ダイアログの外側（暗い背景）を押したら閉じる。
// 文字を選択しようとして、外でマウスを離しただけのときは閉じないよう、押し始めの場所も確認する。
let pressStartedOnBackdrop = false;
editDialog.addEventListener("pointerdown", (event) => {
  pressStartedOnBackdrop = event.target === editDialog;
});
editDialog.addEventListener("click", (event) => {
  if (event.target === editDialog && pressStartedOnBackdrop) {
    closeEditDialog();
  }
});

// ---- 絞り込み・並べ替え ----

const toolbar = document.querySelector("#toolbar");

// 入力欄が変わるたびに、条件を読み取って描き直す（キーワードは1文字ごとに反映）
toolbar.addEventListener("input", () => {
  view = { ...view, ...readToolbar() };
  render();
});

// 「絞り込みを解除」：並べ替え以外の条件を、初期状態に戻す
document.querySelector("#filter-reset").addEventListener("click", () => {
  view = { ...DEFAULT_VIEW, sort: view.sort };
  writeToolbar(view);
  render();
  document.querySelector("#filter-keyword").focus();
});

// 通知バッジ：押すたびに「期限切れだけ表示」を入り切りする
document.querySelector("#overdue-button").addEventListener("click", () => {
  view = { ...view, overdueOnly: !view.overdueOnly };
  render();
});

// 日付をまたいだあとに、タブへ戻ってきたとき、期限切れの表示を最新にする
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    render();
  }
});

// ---- 別のタブで変更されたとき ----
// 同じアプリを2つのタブで開いていても、片方の変更がもう片方に反映されるようにします。

window.addEventListener("storage", (event) => {
  if (event.key !== null && event.key !== STORAGE_KEY) {
    return; // このアプリと関係ない保存データの変更は無視
  }
  tasks = loadTasks();
  render();
  if (editingId !== null && findTaskIndex(tasks, editingId) === -1) {
    closeEditDialog();
  }
});

// ---- 最初の表示 ----
render();
