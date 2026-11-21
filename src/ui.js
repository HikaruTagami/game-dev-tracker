// ui.js
// 画面（DOM）の表示に関する処理だけを書くファイルです。
// データの中身を変える処理は tasks.js に任せます。

import { CATEGORIES, PRIORITIES, STATUSES, getLabel } from "./tasks.js";

// <select> に選択肢（<option>）を入れます。
export function fillSelect(selectElement, options) {
  for (const option of options) {
    const optionElement = document.createElement("option");
    optionElement.value = option.value;
    optionElement.textContent = option.label;
    selectElement.appendChild(optionElement);
  }
}

// タスク1件分の <li> 要素を作ります。
// ユーザーが入力した文字は textContent で入れる（HTMLとして解釈されないので安全）。
function createTaskElement(task) {
  const item = document.createElement("li");
  item.className = `task-item priority-${task.priority}`;
  item.dataset.id = task.id;

  const title = document.createElement("p");
  title.className = "task-title";
  title.textContent = task.title;

  const meta = document.createElement("div");
  meta.className = "task-meta";

  const category = document.createElement("span");
  category.className = "badge";
  category.textContent = getLabel(CATEGORIES, task.category);

  const priority = document.createElement("span");
  priority.className = `badge badge-priority-${task.priority}`;
  priority.textContent = `優先度：${getLabel(PRIORITIES, task.priority)}`;

  const status = document.createElement("span");
  status.className = `badge badge-status-${task.status}`;
  status.textContent = getLabel(STATUSES, task.status);

  const due = document.createElement("span");
  due.className = "task-due";
  due.textContent = task.dueDate ? `期限：${task.dueDate}` : "期限：なし";

  meta.append(category, priority, status, due);
  item.append(title, meta);
  return item;
}

// タスク一覧を描き直します。
// 一度リストを空にして、tasks の中身を全部作り直す、というシンプルな方式です。
export function renderTaskList(tasks) {
  const list = document.querySelector("#task-list");
  const emptyMessage = document.querySelector("#empty-message");
  const count = document.querySelector("#task-count");

  list.replaceChildren(); // 中身を空にする

  for (const task of tasks) {
    list.appendChild(createTaskElement(task));
  }

  emptyMessage.hidden = tasks.length > 0; // タスクがあるときは「まだありません」を隠す
  count.textContent = tasks.length > 0 ? `（${tasks.length}件）` : "";
}

// フォームの下にエラーメッセージを表示します。空文字を渡すと消えます。
export function showFormError(message) {
  const errorElement = document.querySelector("#form-error");
  errorElement.textContent = message;
  errorElement.hidden = message === "";
}
