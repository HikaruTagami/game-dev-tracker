// タスクの操作：追加・編集・削除・絞り込み。保存して、描き直す。

import { DEFAULT_VIEW, addTask, applyView, createTask, deleteTask, findTaskIndex, getTodayString, importSeedTasks, insertTaskAt, toggleDone, updateTask, validateInput } from "./tasks.js";
import { loadTasks, saveTasks } from "./storage.js";
import { $, app, hooks } from "./state.js";
import { getRoute } from "./route.js";
import { render } from "./render.js";
import { closeEditDialog, focusTaskAction, openEditDialog, readEditForm, readToolbar, shake, showError, showToast, writeToolbar } from "./ui.js";

// ---- 保存と再描画 ----

// 一覧を置き換えて、保存して、描き直す。保存できたら true。
export function commit(nextTasks, flash) {
  const previous = app.tasks;
  app.tasks = nextTasks;
  const saved = app.session ? (app.cloud.syncTasks(previous, app.tasks).catch(onSyncError), true) : saveTasks(app.tasks);
  render(flash);
  if (!saved) showToast("保存できませんでした。ブラウザの設定を確認してください。");
  return saved;
}

function onSyncError(error) {
  console.warn("共有に失敗しました", error);
  showToast("共有に失敗しました。最新の状態を読み込み直します。");
  hooks.pullAll();
}

// ---- タスクの追加 ----

function submitTask({ input, errorSelector, make }) {
  const data = make();
  const message = validateInput(data);
  if (message) {
    showError(errorSelector, input, message);
    shake($(input));
    $(input).focus();
    return null;
  }
  showError(errorSelector, input, "");
  const task = createTask(data);
  return commit(addTask(app.tasks, task), { id: task.id, kind: "added" }) ? task : null;
}

$("#task-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const task = submitTask({
    input: "#task-title",
    errorSelector: "#form-error",
    make: () => ({ title: $("#task-title").value, category: $("#task-category").value, priority: $("#task-priority").value, dueDate: $("#task-due").value, node: $("#task-node").value }),
  });
  if (task) {
    // 絞り込み中は、追加したタスクが見えないことがあるので、理由を伝える
    const visible = applyView(app.tasks, app.view, getTodayString()).some((t) => t.id === task.id);
    showToast(visible ? "タスクを追加しました" : "追加しました（いまの絞り込みでは表示されません）");
  }
  if (!validateInput({ title: $("#task-title").value })) {
    $("#task-title").value = "";
    $("#task-due").value = "";
  }
  $("#task-title").focus();
});

$("#node-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const { node } = getRoute();
  const task = submitTask({
    input: "#node-new-title",
    errorSelector: "#node-error",
    make: () => ({ title: $("#node-new-title").value, category: $("#node-new-category").value, priority: "medium", dueDate: "", node: node.id }),
  });
  if (task) {
    showToast("タスクを追加しました");
    $("#node-new-title").value = "";
  }
  $("#node-new-title").focus();
});

// ---- 一覧の操作（2つの一覧で共通。イベント委譲） ----

function bindList(list) {
  list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    const id = event.target.closest(".task-item")?.dataset.id;
    if (!button || !id) return;
    ({ "toggle-done": toggleOne, edit: editOne, delete: deleteOne })[button.dataset.action]?.(id);
  });
  list.addEventListener("change", (event) => {
    const select = event.target.closest('select[data-action="status"]');
    const id = event.target.closest(".task-item")?.dataset.id;
    if (select && id) setStatus(id, select.value);
  });
}
bindList($("#task-list"));
bindList($("#node-list"));

const completedFlash = (id, before, after) => (after === "done" && before !== "done" ? { id, kind: "completed" } : {});

function toggleOne(id) {
  const task = app.tasks.find((t) => t.id === id);
  if (!task) return;
  commit(toggleDone(app.tasks, id), completedFlash(id, task.status, task.status === "done" ? "doing" : "done"));
  focusTaskAction(id, "toggle-done");
}

function setStatus(id, status) {
  const task = app.tasks.find((t) => t.id === id);
  if (!task) return;
  commit(updateTask(app.tasks, id, { status }), completedFlash(id, task.status, status));
  focusTaskAction(id, "status");
}

// 削除は確認ダイアログではなく、「元に戻す」付きのトースト（戻せるのは直前の1件）
function deleteOne(id) {
  const index = findTaskIndex(app.tasks, id);
  if (index === -1) return;
  const removed = app.tasks[index];
  if (!commit(deleteTask(app.tasks, id))) return;
  showToast("タスクを削除しました", {
    actionLabel: "元に戻す",
    onAction: () => commit(insertTaskAt(app.tasks, removed, index), { id: removed.id, kind: "added" }) && showToast("元に戻しました"),
  });
}

// ---- 編集ダイアログ ----

function editOne(id) {
  const task = app.tasks.find((t) => t.id === id);
  if (!task) return;
  app.editingId = id;
  openEditDialog(task);
}

$("#edit-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const id = app.editingId;
  const task = app.tasks.find((t) => t.id === id);
  if (!task) {
    closeEditDialog();
    showToast("このタスクは見つかりませんでした");
    return;
  }
  const input = readEditForm();
  const message = validateInput(input);
  if (message) {
    showError("#edit-error", "#edit-title", message);
    shake($("#edit-title"));
    $("#edit-title").focus();
    return;
  }
  closeEditDialog();
  const previous = app.tasks;
  if (commit(updateTask(app.tasks, id, input), completedFlash(id, task.status, input.status))) {
    showToast("タスクを更新しました", { actionLabel: "元に戻す", onAction: () => commit(previous) && showToast("元に戻しました") });
  }
  focusTaskAction(id, "edit");
});

$("#edit-cancel").addEventListener("click", closeEditDialog);
$("#edit-dialog").addEventListener("close", () => (app.editingId = null));

// 暗い背景を押したら閉じる（文字選択の途中で外へ出ただけのときは閉じない）
let pressedBackdrop = false;
$("#edit-dialog").addEventListener("pointerdown", (event) => (pressedBackdrop = event.target === $("#edit-dialog")));
$("#edit-dialog").addEventListener("click", (event) => event.target === $("#edit-dialog") && pressedBackdrop && closeEditDialog());

// ---- 絞り込み・並べ替え・サンプル取り込み ----

$("#toolbar").addEventListener("input", () => {
  app.view = { ...app.view, ...readToolbar() };
  render();
});

$("#filter-reset").addEventListener("click", () => {
  app.view = { ...DEFAULT_VIEW, sort: app.view.sort };
  writeToolbar(app.view);
  render();
  $("#filter-keyword").focus();
});

$("#overdue-button").addEventListener("click", () => {
  app.view = { ...app.view, overdueOnly: !app.view.overdueOnly };
  if (getRoute().tab !== "tasks") location.hash = "#/tasks";
  else render();
});

$("#node-hide-done").addEventListener("change", (event) => {
  app.nodeHideDone = event.target.checked;
  render();
});

$("#seed-import").addEventListener("click", () => {
  const previous = app.tasks;
  const { tasks: next, count } = importSeedTasks(app.tasks);
  if (count === 0) return showToast("シナリオ資料のタスクは、すべて追加済みです");
  if (commit(next)) showToast(`${count}件のタスクを追加しました`, { actionLabel: "元に戻す", onAction: () => commit(previous) });
});

// 共有モードに入ったとき、この端末のタスクをチームへ取り込む
$("#import-local").addEventListener("click", () => {
  const known = new Set(app.tasks.map((t) => t.id));
  const extra = loadTasks().filter((t) => !known.has(t.id));
  if (extra.length === 0) return showToast("取り込めるタスクはありません。");
  commit([...app.tasks, ...extra]);
  showToast(`この端末の${extra.length}件のタスクをチームに取り込みました`);
});
