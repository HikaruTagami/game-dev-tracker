// 起動と、全体の組み立て。操作を受け取る → データ更新 → 保存 → 表示中の画面を描き直す。

import "./style.css";
import { CATEGORIES, NODES, PRIORITIES, SORTS, STATUSES } from "./data.js";
import {
  DEFAULT_VIEW, addTask, applyView, computeStats, countOverdue, createTask, deleteTask, findTaskIndex, getTodayString,
  importSeedTasks, insertTaskAt, isViewFiltered, toggleDone, updateTask, validateInput,
} from "./tasks.js";
import { STORAGE_KEY, loadTasks, saveTasks } from "./storage.js";
import { renderCharts } from "./charts.js";
import { NOTES_KEY, PIN_LIMIT, addNote, isPin, deleteNote, loadAuthor, loadNotes, saveAuthor, saveNotes, validateNote } from "./notes.js";
import { cloudConfigured, connectCloud } from "./cloud.js";
import { DESIGN_LIMIT, kindOf, listDesigns, newDesign, prepareImage, putDesign, removeDesign } from "./gallery.js";
import { closeDesign, galleryPanel, openDesign, renderGallery, renderNotes, renderStatus } from "./side.js";
import { focusNodeTitle, renderNodeDetail, renderRoadmap } from "./roadmap.js";
import { CHARACTERS, adoptedRow, applyStory, isConceptKey, isStoryKey, newProposal, openCount, storyRow, upsertRow } from "./story.js";
import { closeStoryEditor, initStory, renderConcept, renderStory } from "./story-view.js";
import { iconSvg } from "./icons.js";
import {
  closeEditDialog, fillSelect, focusTaskAction, openEditDialog, readEditForm, readToolbar, renderHero, renderOverdueBadge,
  renderTasksView, replay, shake, showError, showToast, writeToolbar,
} from "./ui.js";

const $ = (selector) => document.querySelector(selector);

let tasks = loadTasks();
let view = { ...DEFAULT_VIEW }; // タスクタブの絞り込み・並べ替え（保存しない）
let nodeHideDone = false; // 場面の詳細で「完了を隠す」
let editingId = null;
let notes = loadNotes();
let storyRows = []; // ストーリーの本文（共有側。行がない項目は data.js の初期の文章）
let proposals = []; // ストーリーの変更案
let owner = false; // 作者（本文を直接編集でき、変更案を採用・却下できる人）
let cloud = null; // 共有サービスとの接続（設定がなければ null）
let session = null; // ログイン中なら共有モード。null ならこの端末だけ

// ---- 選択肢 ----

const NONE = { value: "0", label: "なし" };
const nodeOptions = NODES.map((n) => ({ value: String(n.id), label: `場面${n.id} ${n.title}` }));
const ALL = { value: "all", label: "すべて" };

fillSelect($("#task-category"), CATEGORIES);
fillSelect($("#task-priority"), PRIORITIES);
fillSelect($("#task-node"), [NONE, ...nodeOptions]);
fillSelect($("#node-new-category"), CATEGORIES);
fillSelect($("#edit-category"), CATEGORIES);
fillSelect($("#edit-priority"), PRIORITIES);
fillSelect($("#edit-status"), STATUSES);
fillSelect($("#edit-node"), [NONE, ...nodeOptions]);
fillSelect($("#filter-status"), [ALL, ...STATUSES]);
fillSelect($("#filter-category"), [ALL, ...CATEGORIES]);
fillSelect($("#filter-node"), [ALL, { value: "0", label: "場面なし" }, ...nodeOptions]);
fillSelect($("#sort-select"), SORTS);
$("#task-priority").value = "medium";

// ---- 画面の切り替え（URLの # で管理：#/tasks, #/map, #/map/3, #/story, #/concept, #/concept/designs, #/chat） ----

for (const span of document.querySelectorAll("[data-icon]")) span.innerHTML = iconSvg(span.dataset.icon);

const SUBS = ["chars", "illust", "designs"];

function getRoute() {
  const [, tab, arg, arg2] = location.hash.match(/^#\/(tasks|map|story|concept|chat)(?:\/(\w+))?(?:\/(\w+))?$/) ?? [];
  const node = tab === "map" ? NODES.find((n) => n.id === Number(arg)) : undefined;
  const sub = tab === "concept" && SUBS.includes(arg) ? arg : "world";
  const char = CHARACTERS.some((c) => c.id === arg2) ? arg2 : "main";
  // ストーリーは、ログインして共有を使っているときだけ
  return { tab: tab === "story" && !session ? "tasks" : tab ?? "tasks", node, sub, char };
}

const conceptHash = (sub, char) => (sub === "world" ? "#/concept" : sub === "chars" ? `#/concept/chars/${char}` : `#/concept/${sub}`);

let shownKey = "";

// タブの右に出る小さな数（新着メッセージ・検討中の変更案）。増えたときだけ動かす。
function setBadge(selector, count) {
  const badge = $(selector);
  const text = count > 99 ? "99+" : String(count);
  if (badge.textContent !== text && count > Number(badge.textContent || 0)) replay(badge, "pop");
  badge.textContent = text;
  badge.hidden = count === 0;
}

const CHAT_SEEN_KEY = "game-dev-tracker:chat-seen";
const sentIds = new Set(); // この画面から送ったメッセージ（自分の発言として右に出す）
const isMine = (note) => sentIds.has(note.id) || (session && note.userId === session.user.id);
const readSeen = () => {
  try {
    return localStorage.getItem(CHAT_SEEN_KEY);
  } catch {
    return null;
  }
};
const writeSeen = (at) => {
  try {
    localStorage.setItem(CHAT_SEEN_KEY, at);
  } catch {}
};

function updateChatBadge() {
  const latest = notes.filter((n) => !isPin(n)).at(-1)?.at ?? "";
  let seen = readSeen();
  // チャットを開いているとき、初めて使うときは、すべて読んだことにする
  if (getRoute().tab === "chat" || seen === null) writeSeen((seen = latest || new Date().toISOString()));
  setBadge("#badge-chat", session && getRoute().tab !== "chat" ? notes.filter((n) => !isPin(n) && n.at > seen && !isMine(n)).length : 0);
}

const drawNotes = (options = {}) => {
  renderNotes(notes, { userId: session?.user.id, mineIds: sentIds, ...options });
  updateChatBadge();
};

const VIEWS = ["tasks", "map", "story", "concept", "chat"];

function render(flash = {}) {
  const today = getTodayString();
  const stats = computeStats(tasks, today);
  const { tab, node, sub, char } = getRoute();

  renderHero(stats);
  renderStatus(tasks, stats, today);
  renderOverdueBadge(countOverdue(tasks, today), view.overdueOnly);

  // タブと表示範囲
  for (const button of document.querySelectorAll(".tabs [role=tab]")) {
    const selected = button.dataset.view === tab;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
  }
  for (const button of document.querySelectorAll(".subtabs [role=tab]")) {
    const selected = button.dataset.sub === sub;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
  }
  $("#tab-story").hidden = !session;
  $("#hero").hidden = tab !== "tasks" && tab !== "map";
  for (const name of VIEWS) $(`#view-${name}`).hidden = tab !== name;
  $("#view-concept").dataset.area = sub;
  for (const [id, name] of [["#concept-main", "world"], ["#concept-chars", "chars"], ["#concept-illust", "illust"], ["#concept-designs", "designs"]]) $(id).hidden = sub !== name;
  for (const button of document.querySelectorAll(".chartabs [role=tab]")) {
    const selected = button.dataset.char === char;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
  }
  for (const host of document.querySelectorAll("#char-galleries > [data-char]")) host.hidden = host.dataset.char !== char;
  $("#char-galleries").style.setProperty("--acc", CHARACTERS.find((c) => c.id === char).color);
  $("#map-overview").hidden = !!node;
  $("#map-detail").hidden = !node;
  setBadge("#badge-story", session ? openCount(proposals.filter((p) => isStoryKey(p.key))) : 0);
  setBadge("#badge-concept", session ? openCount(proposals.filter((p) => isConceptKey(p.key))) : 0);
  updateChatBadge();

  if (tab === "story") {
    renderStory();
  } else if (tab === "concept") {
    renderConcept();
  } else if (tab === "tasks") {
    renderTasksView(applyView(tasks, view, today), { today, flash, totalCount: tasks.length, isFiltered: isViewFiltered(view) });
  } else if (tab === "map" && node) {
    const nodeTasks = tasks.filter((t) => t.node === node.id);
    const shown = applyView(nodeTasks, { ...DEFAULT_VIEW, hideDone: nodeHideDone, sort: "priority" }, today);
    renderNodeDetail(node, stats, nodeTasks, shown, { today, flash, hideDone: nodeHideDone });
    $("#node-hide-done").checked = nodeHideDone;
  } else if (tab === "map") {
    renderRoadmap(stats, (id) => (location.hash = `#/map/${id}`));
    renderCharts(stats);
  }

  // 画面を切り替えた直後だけ、先頭へ戻して、表示に動きをつける（場面の詳細は見出しにフォーカス）
  const key = `${tab}/${node?.id ?? ""}/${tab === "concept" ? sub + char : ""}`;
  if (key !== shownKey) {
    const first = shownKey === "";
    shownKey = key;
    window.scrollTo(0, 0);
    if (!first) replay($(`#view-${tab}`), "view-enter");
    if (node) focusNodeTitle();
    if (tab === "chat") {
      $("#note-list").scrollTop = $("#note-list").scrollHeight;
      if (window.matchMedia("(min-width: 720px)").matches) $("#note-text").focus();
    }
  }
}

window.addEventListener("hashchange", () => render());
window.matchMedia("(max-width: 720px)").addEventListener("change", () => render());

$(".tabs").addEventListener("click", (event) => {
  const button = event.target.closest("[role=tab]");
  if (button) location.hash = `#/${button.dataset.view}`;
});
$(".tabs").addEventListener("keydown", (event) => {
  const forward = ["ArrowRight", "ArrowDown"].includes(event.key);
  if (!forward && !["ArrowLeft", "ArrowUp"].includes(event.key)) return;
  event.preventDefault();
  const tabs = [...document.querySelectorAll(".tabs [role=tab]")].filter((t) => !t.hidden).map((t) => t.dataset.view);
  const at = tabs.indexOf(getRoute().tab);
  const next = tabs[(at + (forward ? 1 : tabs.length - 1)) % tabs.length];
  location.hash = `#/${next}`;
  $(`#tab-${next}`).focus();
});
$("#node-back").addEventListener("click", () => (location.hash = "#/map"));

// コンセプトの子タブ（世界観／キャラクター／イラスト／デザイン案）とキャラクターのタブ
$(".subtabs").addEventListener("click", (event) => {
  const button = event.target.closest("[role=tab]");
  if (button) location.hash = conceptHash(button.dataset.sub, getRoute().char);
});
function arrowKeys(container, attr, current, go) {
  container.addEventListener("keydown", (event) => {
    const forward = event.key === "ArrowRight";
    if (!forward && event.key !== "ArrowLeft") return;
    const ids = [...container.querySelectorAll("[role=tab]")].map((b) => b.dataset[attr]);
    const next = ids[(ids.indexOf(current()) + (forward ? 1 : ids.length - 1)) % ids.length];
    go(next);
    container.querySelector(`[data-${attr}="${next}"]`).focus();
  });
}
arrowKeys($(".subtabs"), "sub", () => getRoute().sub, (sub) => (location.hash = conceptHash(sub, getRoute().char)));
$(".chartabs").addEventListener("click", (event) => {
  const button = event.target.closest("[role=tab]");
  if (button) location.hash = conceptHash("chars", button.dataset.char);
});
arrowKeys($(".chartabs"), "char", () => getRoute().char, (char) => (location.hash = conceptHash("chars", char)));

// ---- 保存と再描画 ----

// 一覧を置き換えて、保存して、描き直す。保存できたら true。
function commit(nextTasks, flash) {
  const previous = tasks;
  tasks = nextTasks;
  const saved = session ? (cloud.syncTasks(previous, tasks).catch(onSyncError), true) : saveTasks(tasks);
  render(flash);
  if (!saved) showToast("保存できませんでした。ブラウザの設定を確認してください。");
  return saved;
}

function onSyncError(error) {
  console.warn("共有に失敗しました", error);
  showToast("共有に失敗しました。最新の状態を読み込み直します。");
  pullAll();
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
  return commit(addTask(tasks, task), { id: task.id, kind: "added" }) ? task : null;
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
    const visible = applyView(tasks, view, getTodayString()).some((t) => t.id === task.id);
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
  const task = tasks.find((t) => t.id === id);
  if (!task) return;
  commit(toggleDone(tasks, id), completedFlash(id, task.status, task.status === "done" ? "doing" : "done"));
  focusTaskAction(id, "toggle-done");
}

function setStatus(id, status) {
  const task = tasks.find((t) => t.id === id);
  if (!task) return;
  commit(updateTask(tasks, id, { status }), completedFlash(id, task.status, status));
  focusTaskAction(id, "status");
}

// 削除は確認ダイアログではなく、「元に戻す」付きのトースト（戻せるのは直前の1件）
function deleteOne(id) {
  const index = findTaskIndex(tasks, id);
  if (index === -1) return;
  const removed = tasks[index];
  if (!commit(deleteTask(tasks, id))) return;
  showToast("タスクを削除しました", {
    actionLabel: "元に戻す",
    onAction: () => commit(insertTaskAt(tasks, removed, index), { id: removed.id, kind: "added" }) && showToast("元に戻しました"),
  });
}

// ---- 編集ダイアログ ----

function editOne(id) {
  const task = tasks.find((t) => t.id === id);
  if (!task) return;
  editingId = id;
  openEditDialog(task);
}

$("#edit-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const id = editingId;
  const task = tasks.find((t) => t.id === id);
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
  if (commit(updateTask(tasks, id, input), completedFlash(id, task.status, input.status))) showToast("タスクを更新しました");
  focusTaskAction(id, "edit");
});

$("#edit-cancel").addEventListener("click", closeEditDialog);
$("#edit-dialog").addEventListener("close", () => (editingId = null));

// 暗い背景を押したら閉じる（文字選択の途中で外へ出ただけのときは閉じない）
let pressedBackdrop = false;
$("#edit-dialog").addEventListener("pointerdown", (event) => (pressedBackdrop = event.target === $("#edit-dialog")));
$("#edit-dialog").addEventListener("click", (event) => event.target === $("#edit-dialog") && pressedBackdrop && closeEditDialog());

// ---- 絞り込み・並べ替え・サンプル取り込み ----

$("#toolbar").addEventListener("input", () => {
  view = { ...view, ...readToolbar() };
  render();
});

$("#filter-reset").addEventListener("click", () => {
  view = { ...DEFAULT_VIEW, sort: view.sort };
  writeToolbar(view);
  render();
  $("#filter-keyword").focus();
});

$("#overdue-button").addEventListener("click", () => {
  view = { ...view, overdueOnly: !view.overdueOnly };
  if (getRoute().tab !== "tasks") location.hash = "#/tasks";
  else render();
});

$("#node-hide-done").addEventListener("change", (event) => {
  nodeHideDone = event.target.checked;
  render();
});

$("#seed-import").addEventListener("click", () => {
  const previous = tasks;
  const { tasks: next, count } = importSeedTasks(tasks);
  if (count === 0) return showToast("シナリオ資料のタスクは、すべて追加済みです");
  if (commit(next)) showToast(`${count}件のタスクを追加しました`, { actionLabel: "元に戻す", onAction: () => commit(previous) });
});

// ---- 書置き ----

$("#note-author").value = loadAuthor();

// 送信と、ピン止め。固定したお知らせは、書置きと同じ置き場に「pin~」つきのIDで保存する。
function postNote(author, text, pinned) {
  if (pinned && notes.filter(isPin).length >= PIN_LIMIT) return showToast(`固定できるのは${PIN_LIMIT}件までです。古いお知らせの固定を解除してください。`);
  notes = addNote(notes, author, text, new Date(), pinned);
  const note = notes.find((n) => n.id === notes.at(-1).id);
  sentIds.add(note.id);
  if (session) cloud.addNote(note).catch(() => (showToast("書置きを送れませんでした。"), pullAll()));
  else if (!saveNotes(notes)) showToast("書置きを保存できませんでした。");
  drawNotes({ scroll: !pinned });
  if (pinned) showToast("お知らせに固定しました");
  return note;
}

$("#note-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const message = validateNote($("#note-text").value);
  showError("#note-error", "#note-text", message);
  if (message) {
    shake($("#note-text"));
    $("#note-text").focus();
    return;
  }
  saveAuthor($("#note-author").value.trim());
  postNote($("#note-author").value, $("#note-text").value, $("#note-pin").checked);
  $("#note-text").value = "";
  $("#note-pin").checked = false;
  $("#note-text").focus();
});

$("#board").addEventListener("click", (event) => {
  const action = event.target.closest("[data-action]")?.dataset.action;
  const item = event.target.closest("[data-id]");
  if (!item || !["delete-note", "pin-note"].includes(action)) return;
  const id = item.dataset.id;
  if (action === "pin-note") {
    const note = notes.find((n) => n.id === id);
    if (note) postNote(note.author, note.text, true);
    return;
  }
  notes = deleteNote(notes, id);
  if (session) cloud.removeNote(id).catch(() => (showToast("削除できませんでした。"), pullAll()));
  else saveNotes(notes);
  drawNotes();
});

// ---- デザイン案 ----

let designs = [];
const channel = "BroadcastChannel" in window ? new BroadcastChannel("game-dev-tracker") : null;

async function refreshDesigns() {
  try {
    designs = session ? await cloud.listDesigns() : await listDesigns();
  } catch {
    designs = [];
    showToast("画像の保存領域を開けませんでした。");
  }
  renderGallery(designs);
}
channel?.addEventListener("message", () => !cloudConfigured && refreshDesigns());

// 画像の置き場（デザイン案・イラスト・キャラクターごと）を組み立てる
const illustHost = $("#concept-illust");
illustHost.append(galleryPanel("illust", { title: "確定イラスト", hint: "完成・確定したイラストを、ファイルでアップロードします。検討中の画像は「デザイン案」へ。押すと大きく表示します。", caption: "例：タイトル画面の背景（確定）", empty: "まだ確定イラストはありません。" }));
for (const c of CHARACTERS) {
  const host = document.createElement("div");
  host.dataset.char = c.id;
  host.style.setProperty("--acc", c.color);
  host.append(galleryPanel(`char-${c.id}`, { title: `${c.title}のキャラクターデザイン`, hint: "確定したデザイン画（正面・全身・表情など）をアップロードします。押すと大きく表示します。", caption: "例：正面・全身（確定）", empty: "まだデザイン画はありません。" }));
  $("#char-galleries").append(host);
}
for (const input of document.querySelectorAll("#view-concept form[data-kind] [name=author]")) input.value = loadAuthor();

$("#view-concept").addEventListener("submit", async (event) => {
  const form = event.target.closest("form[data-kind]");
  if (!form) return;
  event.preventDefault();
  const kind = form.dataset.kind;
  const error = form.nextElementSibling;
  const fileInput = form.elements.file;
  const setError = (message) => {
    error.textContent = message;
    error.hidden = message === "";
    fileInput.setAttribute("aria-invalid", String(message !== ""));
  };
  const submit = form.querySelector("button[type=submit]");
  const file = fileInput.files[0];
  if (!file) return setError("画像を選んでください。");
  setError("");
  submit.disabled = true;
  try {
    if (designs.length >= DESIGN_LIMIT) throw new Error(`保存できるのは${DESIGN_LIMIT}枚までです。古い画像を削除してください。`);
    const blob = await prepareImage(file);
    const design = newDesign(blob, form.elements.caption.value, form.elements.author.value, new Date(), kind);
    saveAuthor(form.elements.author.value.trim());
    if (session) await cloud.addDesign(design);
    else await putDesign(design);
    form.reset();
    form.elements.author.value = loadAuthor();
    await refreshDesigns();
    channel?.postMessage("designs");
    showToast("画像を追加しました");
  } catch (e) {
    setError(e?.message?.includes("画像") || e?.message?.includes("まで") ? e.message : "画像を保存できませんでした。");
  } finally {
    submit.disabled = false;
  }
});

$("#view-concept").addEventListener("click", (event) => {
  const id = event.target.closest(".design-thumb")?.dataset.id;
  const design = designs.find((d) => d.id === id);
  if (design) openDesign(design);
});

$("#design-close").addEventListener("click", closeDesign);
$("#design-dialog").addEventListener("close", closeDesign);
$("#design-dialog").addEventListener("click", (event) => event.target === $("#design-dialog") && closeDesign());

$("#design-delete").addEventListener("click", async () => {
  const removed = designs.find((d) => d.id === $("#design-delete").dataset.id);
  if (!removed) return;
  closeDesign();
  try {
    await (session ? cloud.removeDesign(removed.id) : removeDesign(removed.id));
    await refreshDesigns();
    channel?.postMessage("designs");
    showToast("デザイン案を削除しました", session ? {} : {
      actionLabel: "元に戻す",
      onAction: async () => {
        await putDesign(removed);
        await refreshDesigns();
        channel?.postMessage("designs");
        showToast("元に戻しました");
      },
    });
  } catch {
    showToast("削除できませんでした。");
  }
});

// ---- 共有（ログイン・読み込み・更新） ----

const pullTasks = async () => {
  tasks = await cloud.listTasks();
  render();
  if (editingId !== null && findTaskIndex(tasks, editingId) === -1) closeEditDialog();
};
const pullNotes = async () => {
  notes = await cloud.listNotes();
  drawNotes({ scroll: true });
};

// ストーリーのテーブルがまだなくても、ほかの機能は動くようにする
const pullStory = async () => {
  try {
    storyRows = await cloud.listStory();
    applyStory(storyRows);
    render();
  } catch (error) {
    console.warn("ストーリーを読み込めませんでした", error);
  }
};
const pullProposals = async () => {
  try {
    proposals = await cloud.listProposals();
    render();
  } catch (error) {
    console.warn("変更案を読み込めませんでした", error);
  }
};
const pullOwner = async () => {
  owner = await cloud.isOwner(session.user.email).catch(() => false);
};

async function pullAll() {
  if (!session) return;
  try {
    await Promise.all([pullTasks(), pullNotes(), refreshDesigns(), pullOwner().then(() => Promise.all([pullStory(), pullProposals()]))]);
  } catch (error) {
    console.warn("共有データを読み込めませんでした", error);
    showToast("共有データを読み込めませんでした。");
  }
}

let refreshTimer = 0;
function scheduleRefresh(table) {
  if (!session) return;
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => ({ tasks: pullTasks, notes: pullNotes, designs: refreshDesigns, story: pullStory, story_proposals: pullProposals })[table]?.().catch(() => {}), 300);
}

function updateAuthUi() {
  $("#auth-box").hidden = !session;
  $("#auth-state").textContent = session ? `共有中：${session.user.email}` : "";
  $("#auth-button").textContent = "ログアウト";
  $("#note-hint").textContent = session ? "チーム全員に共有されます。" : "この端末のブラウザ内にだけ保存されます。";
  $("#import-local").hidden = !(session && loadTasks().length);
}

// ---- ログイン画面（共有を使う設定のとき、ログインするまで他は表示しない） ----

const gateMessage = (text, ok = false) => {
  const el = $("#gate-message");
  el.hidden = !text;
  el.textContent = text;
  el.classList.toggle("is-ok", ok);
};

function showGate(state) {
  document.documentElement.classList.add("is-locked");
  $("#gate").hidden = false;
  $("#gate-status").hidden = state === "form";
  $("#gate-form").hidden = state !== "form";
  if (state === "error") {
    $("#gate-status").textContent = "共有サービスに接続できませんでした。時間をおいて、ページを開き直してください。";
  }
  if (state === "form") $("#gate-email").focus();
}

async function unlock() {
  document.documentElement.classList.remove("is-locked");
  $("#gate").hidden = true;
  updateAuthUi();
  await pullAll();
}

function lock() {
  tasks = [];
  notes = [];
  editingId = null;
  closeEditDialog();
  closeDesign();
  designs = [];
  storyRows = [];
  proposals = [];
  owner = false;
  applyStory(storyRows);
  closeStoryEditor();
  for (const id of ["#story-body", "#concept-body", "#char-body", "#task-list"]) $(id).replaceChildren();
  render();
  drawNotes();
  renderGallery(designs);
  updateAuthUi();
  gateMessage("");
  showGate("form");
}

async function handleSession(next) {
  if (next && !session) {
    session = next;
    await unlock();
  } else if (!next && session) {
    session = null;
    lock();
  } else {
    session = next;
  }
}

let cooldownTimer = null;
function startCooldown(seconds) {
  const button = $("#gate-send");
  clearInterval(cooldownTimer);
  let left = seconds;
  const tick = () => {
    button.disabled = left > 0;
    button.textContent = left > 0 ? `もう一度送る（${left}秒後）` : "リンクを再送する";
    if (left-- <= 0) clearInterval(cooldownTimer);
  };
  tick();
  cooldownTimer = setInterval(tick, 1000);
}

const gateEmail = () => $("#gate-email").value.trim();
const validEmail = (email) => /^\S+@\S+\.\S+$/.test(email);

$("#gate-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = gateEmail();
  if (!validEmail(email)) return void gateMessage("メールアドレスを入力してください。");
  $("#gate-send").disabled = true;
  gateMessage("");
  try {
    await cloud.sendLoginLink(email);
    $("#gate-code-box").hidden = false;
    gateMessage("メールを送りました。届いたリンクを開くと、この画面が自動で切り替わります。", true);
    startCooldown(60);
  } catch (error) {
    const text = error?.message ?? "";
    gateMessage(
      /not allowed|not found|signups/i.test(text) ? "このメールアドレスは招待されていません。管理者に招待を頼んでください。"
        : /rate limit|429/i.test(text) || error?.status === 429 ? "メールの送信回数が上限に達しています。1時間ほど待ってから、もう一度お試しください。"
        : "送れませんでした。しばらくしてからもう一度お試しください。",
    );
    $("#gate-send").disabled = false;
  }
});

$("#gate-verify").addEventListener("click", async () => {
  const email = gateEmail();
  const code = $("#gate-code").value.replace(/\s/g, "");
  if (!validEmail(email) || !/^\d{6,10}$/.test(code)) return void gateMessage("メールアドレスと、メールに書かれた数字のコードを入力してください。");
  try {
    await cloud.verifyLoginCode(email, code);
  } catch {
    gateMessage("コードが違うか、期限が切れています。");
  }
});

$("#auth-button").addEventListener("click", () => cloud.signOut());

$("#import-local").addEventListener("click", () => {
  const known = new Set(tasks.map((t) => t.id));
  const extra = loadTasks().filter((t) => !known.has(t.id));
  if (extra.length === 0) return showToast("取り込めるタスクはありません。");
  commit([...tasks, ...extra]);
  showToast(`この端末の${extra.length}件のタスクをチームに取り込みました`);
});

// ---- ストーリー ----

const sayStoryFailed = () => {
  showToast("ストーリーを保存できませんでした。");
  pullStory();
  pullProposals();
};
const setProposalStatus = (id, status) => {
  proposals = proposals.map((p) => (p.id === id ? { ...p, status, decided_at: new Date().toISOString() } : p));
};

initStory({
  state: () => ({ concept: getRoute(), shared: !!session, rows: storyRows, proposals, owner, userId: session?.user.id, author: loadAuthor() }),
  // 作者が本文を直接書き換える
  save(key, data) {
    const row = storyRow(key, data, loadAuthor() || "作者");
    storyRows = upsertRow(storyRows, row);
    applyStory(storyRows);
    render();
    cloud.saveStory(row).catch(sayStoryFailed);
  },
  // 仲間が変更案を出す
  propose(key, data) {
    const proposal = { ...newProposal(key, data, data.author), user_id: session.user.id };
    saveAuthor(proposal.author === "名無し" ? "" : proposal.author);
    proposals = [...proposals, proposal];
    render();
    const { user_id, ...row } = proposal;
    cloud.addProposal(row).catch(sayStoryFailed);
    showToast("変更案を出しました");
  },
  // 作者が採用する：本文に反映してから、案を「採用」にする
  adopt(id) {
    const proposal = proposals.find((p) => p.id === id);
    if (!proposal) return;
    const row = adoptedRow(proposal, loadAuthor() || "作者");
    storyRows = upsertRow(storyRows, row);
    applyStory(storyRows);
    setProposalStatus(id, "adopted");
    render();
    cloud.saveStory(row).then(() => cloud.decideProposal(id, "adopted")).catch(sayStoryFailed);
    showToast("本文に反映しました");
  },
  reject(id) {
    setProposalStatus(id, "rejected");
    render();
    cloud.decideProposal(id, "rejected").catch(sayStoryFailed);
  },
  withdraw(id) {
    proposals = proposals.filter((p) => p.id !== id);
    render();
    cloud.removeProposal(id).catch(sayStoryFailed);
  },
});

async function boot() {
  showGate("connecting");
  const failed = /error_code=|error=access_denied/.test(location.search + location.hash);
  try {
    cloud = await connectCloud();
    session = await cloud.getSession();
  } catch (error) {
    console.warn("共有サービスに接続できませんでした", error);
    cloud = null;
    return showGate("error");
  }
  if (location.search.includes("code=") || failed) history.replaceState(null, "", location.pathname + location.hash);
  cloud.onSession(handleSession);
  cloud.subscribe(scheduleRefresh);
  setInterval(() => document.visibilityState === "visible" && session && !cloud.isBusy() && pullAll(), 30000);
  if (session) return void (await unlock());
  showGate("form");
  if (failed) gateMessage("リンクの期限が切れているか、すでに使われています。もう一度送ってください。");
}

// 日付をまたいだあとにタブへ戻ったときや、別のタブでの変更を反映する
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  render();
  if (session) pullAll();
  // 別のタブでログインしたのに、この画面に知らせが届かなかったときの保険
  else if (cloud) cloud.getSession().then((next) => next && handleSession(next)).catch(() => {});
});
window.addEventListener("storage", (event) => {
  if (cloudConfigured) return; // 共有を使う設定のときは、この端末の保存は見ない
  if (event.key === NOTES_KEY) {
    notes = loadNotes();
    drawNotes({ scroll: true });
    return;
  }
  if (event.key !== null && event.key !== STORAGE_KEY) return;
  tasks = loadTasks();
  render();
  if (editingId !== null && findTaskIndex(tasks, editingId) === -1) closeEditDialog();
});

if (cloudConfigured) {
  boot();
} else {
  updateAuthUi();
  render();
  drawNotes({ scroll: true });
  refreshDesigns();
}
