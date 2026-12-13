// チャット（書置き）：送信・ピン止め・削除と、未読バッジ。固定したお知らせは、書置きと同じ置き場に「pin~」つきのIDで保存する。

import { PIN_LIMIT, addNote, deleteNote, isPin, loadAuthor, restoreNote, saveAuthor, saveNotes, validateNote } from "./notes.js";
import { renderNotes } from "./side.js";
import { $, app, hooks } from "./state.js";
import { getRoute } from "./route.js";
import { setBadge, shake, showError, showToast } from "./ui.js";

const CHAT_SEEN_KEY = "game-dev-tracker:chat-seen";
const sentIds = new Set(); // この画面から送ったメッセージ（自分の発言として右に出す）
const isMine = (note) => sentIds.has(note.id) || (app.session && note.userId === app.session.user.id);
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

export function updateChatBadge() {
  const latest = app.notes.filter((n) => !isPin(n)).at(-1)?.at ?? "";
  let seen = readSeen();
  // チャットを開いているとき、初めて使うときは、すべて読んだことにする
  if (getRoute().tab === "chat" || seen === null) writeSeen((seen = latest || new Date().toISOString()));
  setBadge("#badge-chat", app.session && getRoute().tab !== "chat" ? app.notes.filter((n) => !isPin(n) && n.at > seen && !isMine(n)).length : 0);
}

export const drawNotes = (options = {}) => {
  renderNotes(app.notes, { userId: app.session?.user.id, mineIds: sentIds, ...options });
  updateChatBadge();
};

// 送信と、ピン止め。固定したお知らせは、書置きと同じ置き場に「pin~」つきのIDで保存する。
function postNote(author, text, pinned) {
  if (pinned && app.notes.filter(isPin).length >= PIN_LIMIT) return showToast(`固定できるのは${PIN_LIMIT}件までです。古いお知らせの固定を解除してください。`);
  app.notes = addNote(app.notes, author, text, new Date(), pinned);
  const note = app.notes.find((n) => n.id === app.notes.at(-1).id);
  sentIds.add(note.id);
  if (app.session) app.cloud.addNote(note).catch(() => (showToast("書置きを送れませんでした。"), hooks.pullAll()));
  else if (!saveNotes(app.notes)) showToast("書置きを保存できませんでした。");
  drawNotes({ scroll: !pinned });
  if (pinned) showToast("お知らせに固定しました");
  return note;
}

export function initChat() {
  $("#note-author").value = loadAuthor();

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
      const note = app.notes.find((n) => n.id === id);
      if (note) postNote(note.author, note.text, true);
      return;
    }
    const removed = app.notes.find((n) => n.id === id);
    app.notes = deleteNote(app.notes, id);
    if (app.session) app.cloud.removeNote(id).catch(() => (showToast("削除できませんでした。"), hooks.pullAll()));
    else saveNotes(app.notes);
    drawNotes();
    if (!removed) return;
    // 削除は「元に戻す」付き。同じID・同じ時刻で戻すので、並び順も変わらない
    showToast(isPin(removed) ? "お知らせの固定を解除しました" : "メッセージを削除しました", {
      actionLabel: "元に戻す",
      onAction: () => {
        app.notes = restoreNote(app.notes, removed);
        if (app.session) app.cloud.addNote(removed).catch(() => (showToast("戻せませんでした。"), hooks.pullAll()));
        else saveNotes(app.notes);
        drawNotes();
        showToast("元に戻しました");
      },
    });
  });
}
