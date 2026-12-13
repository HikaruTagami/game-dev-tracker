// 画面（DOM）の描画。データの変更は tasks.js に任せる。

import { CATEGORIES, NODES, PRIORITIES, STATUSES } from "./data.js";
import { daysBetween, getLabel, isOverdue } from "./tasks.js";

const $ = (selector) => document.querySelector(selector);
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export function fillSelect(select, options) {
  select.replaceChildren(...options.map(({ value, label }) => Object.assign(el("option"), { value, textContent: label })));
}

// 動きを一度だけ見せたいときに使う（クラスを付け直してアニメーションをやり直す）
export function replay(element, className) {
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
}

export const shake = (element) => {
  replay(element, "shake");
  element.addEventListener("animationend", () => element.classList.remove("shake"), { once: true });
};

// エラー文を表示（空文字で消す）。入力欄には aria-invalid を付ける。
export function showError(errorSelector, inputSelector, message) {
  const error = $(errorSelector);
  error.textContent = message;
  error.hidden = message === "";
  $(inputSelector).setAttribute("aria-invalid", String(message !== ""));
}

// ---- タスク一覧 ----

const CHECK_PATH = "M5 12.5l4.5 4.5L19 7.5";

function describeDue(task, today, overdue) {
  if (!task.dueDate) return "期限：なし";
  if (overdue) return `期限：${task.dueDate}（${daysBetween(task.dueDate, today)}日超過）`;
  if (task.dueDate === today && task.status !== "done") return `期限：${task.dueDate}（今日まで）`;
  return `期限：${task.dueDate}`;
}

function createTaskElement(task, today, showNode) {
  const done = task.status === "done";
  const overdue = isOverdue(task, today);
  const item = el("li", `task-item priority-${task.priority}${done ? " is-done" : ""}${overdue ? " is-overdue" : ""}`);
  item.dataset.id = task.id;

  const check = el("button", "task-check");
  check.type = "button";
  check.dataset.action = "toggle-done";
  check.setAttribute("aria-pressed", String(done));
  check.setAttribute("aria-label", done ? `「${task.title}」を未完了に戻す` : `「${task.title}」を完了にする`);
  check.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${CHECK_PATH}"/></svg>`;

  const status = el("select", `status-select status-${task.status}`);
  status.dataset.action = "status";
  status.setAttribute("aria-label", `「${task.title}」の状態`);
  fillSelect(status, STATUSES);
  status.value = task.status;

  const due = el("span", `task-due${overdue ? " is-overdue" : task.dueDate === today && !done ? " is-today" : ""}`, describeDue(task, today, overdue));

  const meta = el("div", "task-meta");
  meta.append(el("span", `badge badge-cat-${task.category}`, getLabel(CATEGORIES, task.category)));
  if (showNode && task.node) meta.append(el("span", "badge badge-node", `場面${task.node}`));
  meta.append(el("span", `badge badge-priority-${task.priority}`, `優先度：${getLabel(PRIORITIES, task.priority)}`), status, due);

  const body = el("div", "task-body");
  body.append(el("p", "task-title", task.title), meta);

  const actions = el("div", "task-actions");
  for (const [action, text] of [["edit", "編集"], ["delete", "削除"]]) {
    const button = el("button", `btn-text btn-${action}`, text);
    button.type = "button";
    button.dataset.action = action;
    button.setAttribute("aria-label", `「${task.title}」を${text}`);
    actions.append(button);
  }

  item.append(check, body, actions);
  return item;
}

// listEl の中身を tasks で作り直す。flash = { id, kind: "added" | "completed" } で動きを付ける。
export function renderList(listEl, tasks, { today, flash = {}, showNode = false }) {
  listEl.replaceChildren(
    ...tasks.map((task) => {
      const item = createTaskElement(task, today, showNode);
      if (flash.id === task.id && flash.kind) item.classList.add(`flash-${flash.kind}`);
      return item;
    }),
  );
}

// 描き直しで消えたフォーカスを、同じタスクの同じボタンに戻す
export function focusTaskAction(id, action) {
  for (const item of document.querySelectorAll(".task-item")) {
    if (item.dataset.id === id && item.offsetParent !== null) item.querySelector(`[data-action="${action}"]`)?.focus();
  }
}

// ---- タスクタブ ----

export function renderTasksView(tasks, { today, flash, totalCount, isFiltered }) {
  renderList($("#task-list"), tasks, { today, flash, showNode: true });
  const empty = $("#empty-message");
  empty.hidden = tasks.length > 0;
  empty.textContent =
    totalCount === 0 ? "まだタスクがありません。上のフォームから追加してみましょう。" : "条件に合うタスクがありません。絞り込みを解除してみましょう。";
  $("#task-count").textContent = totalCount === 0 ? "" : isFiltered ? `（${tasks.length}件 / 全${totalCount}件）` : `（${tasks.length}件）`;
  $("#filter-reset").hidden = !isFiltered;
}

const TOOLBAR = { keyword: "#filter-keyword", status: "#filter-status", category: "#filter-category", node: "#filter-node", sort: "#sort-select" };

export function readToolbar() {
  const view = Object.fromEntries(Object.entries(TOOLBAR).map(([key, selector]) => [key, $(selector).value]));
  return { ...view, hideDone: $("#filter-hide-done").checked };
}

export function writeToolbar(view) {
  for (const [key, selector] of Object.entries(TOOLBAR)) $(selector).value = view[key];
  $("#filter-hide-done").checked = view.hideDone;
}

// ---- 通知バッジ（期限切れの件数） ----

let previousOverdue = 0;

export function renderOverdueBadge(count, active) {
  const button = $("#overdue-button");
  const badge = $("#overdue-badge");
  badge.textContent = String(count);
  badge.hidden = count === 0;
  button.disabled = count === 0 && !active;
  button.setAttribute("aria-pressed", String(active));
  button.classList.toggle("has-overdue", count > 0);
  button.setAttribute(
    "aria-label",
    active ? `期限切れ${count}件を表示中。押すと解除します` : count ? `期限切れ${count}件。押すと期限切れだけを表示します` : "期限切れのタスクはありません",
  );
  if (count > previousOverdue) replay(badge, "pop");
  previousOverdue = count;
}

// ---- 進捗ゲージ ----

let previousDone = null;
let wasComplete = false;

let heroDrawn = false;

export function renderHero(stats) {
  const hero = $("#hero");
  const doneEl = $("#hero-done");
  doneEl.textContent = stats.done;
  $("#hero-total").textContent = stats.total;
  if (previousDone !== null && stats.done > previousDone) replay(doneEl, "pop");
  previousDone = stats.done;

  const remaining = stats.total - stats.done;
  $("#hero-note").textContent =
    stats.total === 0
      ? "タスクを追加すると、ここに進捗が表示されます。"
      : remaining === 0
        ? "すべてのタスクが完了しました。"
        : `残り${remaining}件${stats.overdue ? `（うち期限切れ${stats.overdue}件）` : ""}`;

  $("#hero-rate").textContent = `${stats.rate}%`;

  const complete = stats.total > 0 && stats.done === stats.total;
  hero.classList.toggle("is-complete", complete);
  if (complete && !wasComplete) replay(hero, "celebrate");
  wasComplete = complete;

  const segments = $("#hero-segments");
  segments.replaceChildren(
    ...["done", "doing", "todo"]
      .flatMap((kind) => Array.from({ length: stats[kind] }, () => el("span", `segment segment-${kind}`)))
      .map((segment, i) => (segment.style.setProperty("--i", Math.min(i, 60)), segment)),
  );
  // 最初に描いたときだけ、ゲージを左から順に点灯させる
  segments.classList.toggle("intro", !heroDrawn && stats.total > 0);
  heroDrawn ||= stats.total > 0;
  segments.setAttribute("aria-label", `進捗：全${stats.total}件のうち、完了${stats.done}件、作業中${stats.doing}件、未着手${stats.todo}件`);
}

// ---- 編集ダイアログ ----

const dialog = () => $("#edit-dialog");
const EDIT_FIELDS = { title: "#edit-title", category: "#edit-category", node: "#edit-node", priority: "#edit-priority", status: "#edit-status", dueDate: "#edit-due" };

export function openEditDialog(task) {
  for (const [key, selector] of Object.entries(EDIT_FIELDS)) $(selector).value = task[key];
  showError("#edit-error", "#edit-title", "");
  dialog().showModal();
}

export const closeEditDialog = () => dialog().open && dialog().close();

export const readEditForm = () => Object.fromEntries(Object.entries(EDIT_FIELDS).map(([key, selector]) => [key, $(selector).value]));

// ---- トースト ----

let toastTimer = null;

// 画面下の短いお知らせ。actionLabel と onAction を渡すと「元に戻す」のようなボタンが付く。
export function showToast(message, { actionLabel, onAction } = {}) {
  const area = $("#toast-area");
  clearTimeout(toastTimer);
  const toast = el("div", "toast");
  toast.append(el("span", "", message));
  if (actionLabel && onAction) {
    const button = el("button", "toast-action", actionLabel);
    button.type = "button";
    button.addEventListener("click", () => {
      clearTimeout(toastTimer);
      area.replaceChildren();
      onAction();
    });
    toast.append(button);
  }
  area.replaceChildren(toast);
  toastTimer = setTimeout(() => area.replaceChildren(), actionLabel ? 6000 : 3500);
}

// タブの右に出る小さな数（新着メッセージ・検討中の変更案）。増えたときだけ動かす。
export function setBadge(selector, count) {
  const badge = $(selector);
  const text = count > 99 ? "99+" : String(count);
  if (badge.textContent !== text && count > Number(badge.textContent || 0)) replay(badge, "pop");
  badge.textContent = text;
  badge.hidden = count === 0;
}
