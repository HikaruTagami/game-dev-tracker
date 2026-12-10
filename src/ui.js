// ui.js
// 画面（DOM）の表示に関する処理だけを書くファイルです。
// データの中身を変える処理は tasks.js に任せます。

import { CATEGORIES, PRIORITIES, STATUSES, daysBetween, getLabel, isOverdue } from "./tasks.js";

// ---- 部品づくりの小さな道具 ----

// <select> に選択肢（<option>）を入れます。
export function fillSelect(selectElement, options) {
  for (const option of options) {
    const optionElement = document.createElement("option");
    optionElement.value = option.value;
    optionElement.textContent = option.label;
    selectElement.appendChild(optionElement);
  }
}

const SVG_NS = "http://www.w3.org/2000/svg";

// 完了チェックの「✓」マーク（SVG）を作ります。
function createCheckIcon() {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", "M5 12.5l4.5 4.5L19 7.5");
  svg.appendChild(path);
  return svg;
}

// 一覧の中で使う、文字つきのボタンを作ります。
// data-action は「このボタンは何をするか」の目印で、main.js がこれを見て処理を振り分けます。
function createActionButton(action, text, label) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `btn-text btn-${action}`;
  button.dataset.action = action;
  button.textContent = text;
  button.setAttribute("aria-label", label);
  return button;
}

// ---- タスク一覧 ----

// 期限の表示文字を作ります。例：「期限：2026-12-10（1日超過）」
function describeDue(task, today, overdue) {
  if (!task.dueDate) {
    return "期限：なし";
  }
  if (overdue) {
    return `期限：${task.dueDate}（${daysBetween(task.dueDate, today)}日超過）`;
  }
  if (task.dueDate === today && task.status !== "done") {
    return `期限：${task.dueDate}（今日まで）`;
  }
  return `期限：${task.dueDate}`;
}

// タスク1件分の <li> 要素を作ります。
// ユーザーが入力した文字は textContent で入れる（HTMLとして解釈されないので安全）。
function createTaskElement(task, today) {
  const isDone = task.status === "done";
  const overdue = isOverdue(task, today);

  const item = document.createElement("li");
  item.className = `task-item priority-${task.priority}${isDone ? " is-done" : ""}${overdue ? " is-overdue" : ""}`;
  item.dataset.id = task.id;

  // 完了チェック（丸いボタン）
  const check = document.createElement("button");
  check.type = "button";
  check.className = "task-check";
  check.dataset.action = "toggle-done";
  check.setAttribute("aria-pressed", String(isDone));
  check.setAttribute("aria-label", isDone ? `「${task.title}」を未完了に戻す` : `「${task.title}」を完了にする`);
  check.appendChild(createCheckIcon());

  // タイトルと、その下の情報（カテゴリー・優先度・状態・期限）
  const body = document.createElement("div");
  body.className = "task-body";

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

  const status = document.createElement("select");
  status.className = `status-select status-${task.status}`;
  status.dataset.action = "status";
  status.setAttribute("aria-label", `「${task.title}」の状態`);
  fillSelect(status, STATUSES);
  status.value = task.status;

  const due = document.createElement("span");
  due.className = "task-due";
  due.textContent = describeDue(task, today, overdue);
  if (overdue) {
    due.classList.add("is-overdue");
  } else if (task.dueDate === today && !isDone) {
    due.classList.add("is-today");
  }

  meta.append(category, priority, status, due);
  body.append(title, meta);

  // 編集・削除ボタン
  const actions = document.createElement("div");
  actions.className = "task-actions";
  actions.append(
    createActionButton("edit", "編集", `「${task.title}」を編集`),
    createActionButton("delete", "削除", `「${task.title}」を削除`),
  );

  item.append(check, body, actions);
  return item;
}

// タスク一覧を描き直します。
// 一度リストを空にして、tasks の中身を全部作り直す、というシンプルな方式です。
// tasks には「画面に見せるタスク」（絞り込み・並べ替えのあと）を渡します。
// options:
//   flash      { id, kind }  そのタスクだけに動きをつける。kind は "added" / "completed"
//   today      今日の日付（期限切れの判定に使う）
//   totalCount 絞り込む前の、全タスクの数
//   isFiltered 絞り込みが効いているか
export function renderTaskList(tasks, options) {
  const { flash = {}, today, totalCount, isFiltered } = options;
  const list = document.querySelector("#task-list");
  const emptyMessage = document.querySelector("#empty-message");
  const count = document.querySelector("#task-count");

  list.replaceChildren(); // 中身を空にする

  for (const task of tasks) {
    const item = createTaskElement(task, today);
    if (flash.id === task.id && flash.kind) {
      item.classList.add(`flash-${flash.kind}`);
    }
    list.appendChild(item);
  }

  // 0件のときのメッセージ：「そもそも無い」のか「絞り込みで消えた」のかで文を変える
  emptyMessage.hidden = tasks.length > 0;
  emptyMessage.textContent =
    totalCount === 0
      ? "まだタスクがありません。上のフォームから追加してみましょう。"
      : "条件に合うタスクがありません。絞り込みを解除してみましょう。";

  if (totalCount === 0) {
    count.textContent = "";
  } else if (isFiltered) {
    count.textContent = `（${tasks.length}件 / 全${totalCount}件）`;
  } else {
    count.textContent = `（${tasks.length}件）`;
  }

  document.querySelector("#filter-reset").hidden = !isFiltered;
}

// ---- 絞り込み・並べ替えのバー ----

// バーの中の入力欄から、いまの条件を読み取ります。
export function readToolbar() {
  return {
    keyword: document.querySelector("#filter-keyword").value,
    status: document.querySelector("#filter-status").value,
    category: document.querySelector("#filter-category").value,
    sort: document.querySelector("#sort-select").value,
    hideDone: document.querySelector("#filter-hide-done").checked,
  };
}

// 条件を入力欄に書き戻します（「絞り込みを解除」のときに使う）。
export function writeToolbar(view) {
  document.querySelector("#filter-keyword").value = view.keyword;
  document.querySelector("#filter-status").value = view.status;
  document.querySelector("#filter-category").value = view.category;
  document.querySelector("#sort-select").value = view.sort;
  document.querySelector("#filter-hide-done").checked = view.hideDone;
}

// ---- 通知バッジ（期限切れの件数） ----

let previousOverdueCount = 0;

// ヘッダーの通知バッジを更新します。件数が増えたときだけ、ぽんと弾ませます。
// active は「いま期限切れだけを表示しているか」です。
export function renderOverdueBadge(count, active) {
  const button = document.querySelector("#overdue-button");
  const badge = document.querySelector("#overdue-badge");

  badge.textContent = String(count);
  badge.hidden = count === 0;
  button.disabled = count === 0 && !active; // 0件で表示中でもないなら、押す意味がない
  button.setAttribute("aria-pressed", String(active));
  button.classList.toggle("has-overdue", count > 0);
  button.setAttribute(
    "aria-label",
    active
      ? `期限切れ${count}件を表示中。押すと解除します`
      : count > 0
        ? `期限切れ${count}件。押すと期限切れだけを表示します`
        : "期限切れのタスクはありません",
  );

  if (count > previousOverdueCount) {
    badge.classList.remove("pop");
    void badge.offsetWidth; // アニメーションをやり直すため、いったん描画を確定させる
    badge.classList.add("pop");
  }
  previousOverdueCount = count;
}

// ---- 進捗ゲージ（画面上部） ----

let previousDone = null; // 前回の完了数（増えたときだけ動きをつけるため）
let wasComplete = false;

const RING_RADIUS = 34;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS; // 円周の長さ。リングの進み具合をこれで表す

// 画面上部の進捗ゲージを更新します。
//   ・完了した数（大きな数字）
//   ・進捗率のリング（100%になると✓に変わる）
//   ・タスク1件につき1マスのバー（完了→作業中→未着手の順に並ぶ）
export function renderHero(stats) {
  const hero = document.querySelector("#hero");
  const doneElement = document.querySelector("#hero-done");

  doneElement.textContent = String(stats.done);
  document.querySelector("#hero-total").textContent = String(stats.total);
  if (previousDone !== null && stats.done > previousDone) {
    doneElement.classList.remove("pop");
    void doneElement.offsetWidth;
    doneElement.classList.add("pop");
  }
  previousDone = stats.done;

  const remaining = stats.total - stats.done;
  const note = document.querySelector("#hero-note");
  if (stats.total === 0) {
    note.textContent = "タスクを追加すると、ここに進捗が表示されます。";
  } else if (remaining === 0) {
    note.textContent = "すべてのタスクが完了しました。";
  } else {
    note.textContent = stats.overdue > 0 ? `残り${remaining}件（うち期限切れ${stats.overdue}件）` : `残り${remaining}件`;
  }

  // リング：進捗率に合わせて、円の線を伸ばす
  const ring = document.querySelector("#hero-ring-bar");
  ring.style.strokeDasharray = String(RING_LENGTH);
  ring.style.strokeDashoffset = String(RING_LENGTH * (1 - stats.rate / 100));
  document.querySelector("#hero-rate").textContent = `${stats.rate}%`;

  // 全部完了したら、パーセントを✓に変える（0件のときは完了扱いにしない）
  const isComplete = stats.total > 0 && stats.done === stats.total;
  hero.classList.toggle("is-complete", isComplete);
  if (isComplete && !wasComplete) {
    hero.classList.remove("celebrate");
    void hero.offsetWidth;
    hero.classList.add("celebrate");
  }
  wasComplete = isComplete;

  // マスのバー
  const segments = document.querySelector("#hero-segments");
  segments.replaceChildren();
  const kinds = [
    ...Array(stats.done).fill("done"),
    ...Array(stats.doing).fill("doing"),
    ...Array(stats.todo).fill("todo"),
  ];
  for (const kind of kinds) {
    const segment = document.createElement("span");
    segment.className = `segment segment-${kind}`;
    segments.appendChild(segment);
  }
  segments.setAttribute(
    "aria-label",
    `進捗：全${stats.total}件のうち、完了${stats.done}件、作業中${stats.doing}件、未着手${stats.todo}件`,
  );
}

// 描き直したあとに、キーボード操作の位置（フォーカス）を元のボタンに戻します。
// （一覧を作り直すと、押したボタンが消えてしまい、フォーカスが外れるため）
export function focusTaskAction(id, action) {
  const list = document.querySelector("#task-list");
  const item = [...list.children].find((element) => element.dataset.id === id);
  const target = item?.querySelector(`[data-action="${action}"]`);
  target?.focus();
}

// ---- 追加フォームのエラー表示 ----

// フォームの下にエラーメッセージを表示します。空文字を渡すと消えます。
export function showFormError(message) {
  const errorElement = document.querySelector("#form-error");
  errorElement.textContent = message;
  errorElement.hidden = message === "";
  document.querySelector("#task-title").setAttribute("aria-invalid", String(message !== ""));
}

// 要素を左右に小さく揺らします（入力ミスを知らせる動き）。
export function shake(element) {
  element.classList.remove("shake");
  void element.offsetWidth; // 付け外しを同じ瞬間に済ませないため、いったん描画を確定させる
  element.classList.add("shake");
  element.addEventListener("animationend", () => element.classList.remove("shake"), { once: true });
}

// ---- 編集ダイアログ ----

const editDialog = () => document.querySelector("#edit-dialog");

// タスクの内容を入れた状態で、編集ダイアログを開きます。
export function openEditDialog(task) {
  document.querySelector("#edit-title").value = task.title;
  document.querySelector("#edit-category").value = task.category;
  document.querySelector("#edit-priority").value = task.priority;
  document.querySelector("#edit-status").value = task.status;
  document.querySelector("#edit-due").value = task.dueDate;
  showEditError("");
  editDialog().showModal(); // 画面の中央に開き、背景の操作を止める
}

export function closeEditDialog() {
  if (editDialog().open) {
    editDialog().close();
  }
}

// ダイアログに入力されている内容を、オブジェクトにして返します。
export function readEditForm() {
  return {
    title: document.querySelector("#edit-title").value,
    category: document.querySelector("#edit-category").value,
    priority: document.querySelector("#edit-priority").value,
    status: document.querySelector("#edit-status").value,
    dueDate: document.querySelector("#edit-due").value,
  };
}

// ダイアログの中にエラーメッセージを表示します。空文字を渡すと消えます。
export function showEditError(message) {
  const errorElement = document.querySelector("#edit-error");
  errorElement.textContent = message;
  errorElement.hidden = message === "";
  document.querySelector("#edit-title").setAttribute("aria-invalid", String(message !== ""));
}

// ---- トースト通知 ----

let toastTimer = null;

// 画面の下に、短いお知らせ（トースト）を出します。
// options.actionLabel と options.onAction を渡すと、「元に戻す」のようなボタンがつきます。
// トーストは同時に1つだけ表示します。
export function showToast(message, options = {}) {
  const { actionLabel, onAction } = options;
  const area = document.querySelector("#toast-area");

  clearTimeout(toastTimer);
  area.replaceChildren();

  const toast = document.createElement("div");
  toast.className = "toast";

  const text = document.createElement("span");
  text.textContent = message;
  toast.appendChild(text);

  if (actionLabel && onAction) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "toast-action";
    button.textContent = actionLabel;
    button.addEventListener("click", () => {
      clearTimeout(toastTimer);
      area.replaceChildren();
      onAction();
    });
    toast.appendChild(button);
  }

  area.appendChild(toast);

  // ボタンつきのトーストは、押す時間を残すため少し長めに表示する
  const duration = actionLabel ? 6000 : 3500;
  toastTimer = setTimeout(() => area.replaceChildren(), duration);
}
