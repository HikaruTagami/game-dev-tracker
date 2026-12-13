// チャット（書置き）の描画と、右の欄（ミッション状況：現在地・期限・最近の完了）。

import { NODES } from "./data.js";
import { daysBetween } from "./tasks.js";

const $ = (selector) => document.querySelector(selector);
const el = (tag, className, text) => Object.assign(document.createElement(tag), { className: className ?? "", textContent: text ?? "" });

const pad = (n) => String(n).padStart(2, "0");
const formatTime = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// ---- チャット（書置き） ----

const dayLabel = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
  return days === 0 ? "今日" : days === 1 ? "昨日" : `${d.getMonth() + 1}/${d.getDate()}`;
};

let knownNotes = null; // 前に描いたメッセージ（新しく届いたものだけ動かすため）

// 自分のメッセージは右、ほかの人は左。日付が変わるところに区切りを入れる。
export function renderNotes(notes, { scroll = false, userId = null, mineIds = new Set() } = {}) {
  const list = $("#note-list");
  const items = [];
  let day = "";
  for (const n of notes) {
    const label = dayLabel(n.at);
    if (label !== day) {
      day = label;
      items.push(el("li", "chat-day", label));
    }
    const mine = mineIds.has(n.id) || (userId && n.userId === userId);
    const li = el("li", `note${mine ? " is-mine" : ""}${knownNotes && !knownNotes.has(n.id) ? " enter" : ""}`);
    li.dataset.id = n.id;
    const head = el("div", "note-head");
    const del = el("button", "note-delete", "×");
    del.type = "button";
    del.dataset.action = "delete-note";
    del.setAttribute("aria-label", `${n.author}のメッセージを削除`);
    head.append(el("span", "note-author", n.author), el("time", "note-time", formatTime(n.at)), del);
    li.append(head, el("p", "note-text", n.text));
    items.push(li);
  }
  list.replaceChildren(...items);
  knownNotes = new Set(notes.map((n) => n.id));
  $("#note-empty").hidden = notes.length > 0;
  if (scroll) list.scrollTop = list.scrollHeight;
}

// ---- ミッション状況 ----

const shortDate = (s) => `${s.slice(5, 7)}/${s.slice(8, 10)}`;

function row(className, label, text) {
  const li = el("li", `status-row ${className}`);
  li.append(el("span", "status-label", label), el("span", "status-text", text));
  return li;
}

export function renderStatus(tasks, stats, today) {
  // 現在地：まだ終わっていない最初の場面
  const current = NODES.find((n) => stats.byNode[n.id].total > 0 && stats.byNode[n.id].done < stats.byNode[n.id].total);
  const here = $("#status-current");
  if (current) {
    here.replaceChildren(el("span", "status-label", `場面${current.id}`), Object.assign(el("a", "status-link", current.title), { href: `#/map/${current.id}` }));
  } else {
    here.replaceChildren(el("span", "status-text", stats.total ? "すべての場面をクリアしました。" : "まだタスクがありません。"));
  }

  const upcoming = tasks.filter((t) => t.status !== "done" && t.dueDate).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 5);
  $("#status-due").replaceChildren(
    ...upcoming.map((t) => {
      const days = daysBetween(today, t.dueDate);
      const label = days < 0 ? `${-days}日超過` : days === 0 ? "今日" : `あと${days}日`;
      return row(days < 0 ? "is-late" : days <= 2 ? "is-soon" : "", `${shortDate(t.dueDate)} ${label}`, t.title);
    }),
  );
  $("#status-due-empty").hidden = upcoming.length > 0;

  const recent = tasks.filter((t) => t.status === "done" && t.completedAt).sort((a, b) => b.completedAt.localeCompare(a.completedAt)).slice(0, 5);
  $("#status-done").replaceChildren(...recent.map((t) => row("is-done", "完了", t.title)));
  $("#status-done-empty").hidden = recent.length > 0;
}

// ---- デザイン案 ----

let urls = [];
const revoke = () => {
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls = [];
};

export function renderGallery(designs) {
  revoke();
  $("#design-list").replaceChildren(
    ...designs
      .slice()
      .reverse()
      .map((d) => {
        const li = el("li", "design");
        const button = el("button", "design-thumb");
        button.type = "button";
        button.dataset.id = d.id;
        button.setAttribute("aria-label", `デザイン案「${d.caption || "無題"}」を開く`);
        const img = el("img");
        if (d.url) img.src = d.url;
        else {
          const url = URL.createObjectURL(d.blob);
          urls.push(url);
          img.src = url;
        }
        img.alt = "";
        img.loading = "lazy";
        button.append(img, el("span", "design-caption", d.caption || "（無題）"));
        li.append(button);
        return li;
      }),
  );
  $("#design-empty").hidden = designs.length > 0;
}

let dialogUrl = null;

export function openDesign(d) {
  if (dialogUrl) URL.revokeObjectURL(dialogUrl);
  dialogUrl = d.url ? null : URL.createObjectURL(d.blob);
  $("#design-image").src = d.url ?? dialogUrl;
  $("#design-image").alt = d.caption || "デザイン案";
  $("#design-title").textContent = d.caption || "（無題）";
  $("#design-meta").textContent = `${d.author}　${formatTime(d.at)}`;
  $("#design-delete").dataset.id = d.id;
  $("#design-dialog").showModal();
}

export function closeDesign() {
  const dialog = $("#design-dialog");
  if (dialog.open) dialog.close();
  $("#design-image").removeAttribute("src");
  if (dialogUrl) URL.revokeObjectURL(dialogUrl);
  dialogUrl = null;
}
