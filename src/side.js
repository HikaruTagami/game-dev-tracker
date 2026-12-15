// チャット（書置き）の描画と、右の欄（ミッション状況：現在地・期限・最近の完了）。

import { NODES } from "./data.js";
import { daysBetween } from "./tasks.js";
import { kindOf } from "./gallery.js";
import { isPin, loadAuthor } from "./notes.js";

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

// 固定したお知らせ：チャットの上と、右の欄（どのタブでも見える）に出す
function renderPins(pins) {
  $("#pin-board").hidden = $("#pin-status").hidden = pins.length === 0;
  $("#pin-list").replaceChildren(
    ...pins.map((n) => {
      const li = el("li", "pin");
      li.dataset.id = n.id;
      const unpin = el("button", "note-delete", "解除");
      unpin.type = "button";
      unpin.dataset.action = "delete-note";
      unpin.setAttribute("aria-label", "お知らせの固定を解除");
      li.append(el("p", "pin-text", n.text), el("span", "pin-meta", `${n.author}　${formatTime(n.at)}`), unpin);
      return li;
    }),
  );
  $("#status-pins").replaceChildren(
    ...pins.map((n) => {
      const li = el("li", "status-row pin-row");
      li.append(el("span", "status-label", n.author), el("span", "status-text", n.text));
      return li;
    }),
  );
}

// 自分のメッセージは右、ほかの人は左。日付が変わるところに区切りを入れる。
export function renderNotes(all, { scroll = false, userId = null, mineIds = new Set() } = {}) {
  const notes = all.filter((n) => !isPin(n));
  renderPins(all.filter(isPin));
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
    const pin = el("button", "note-pin", "固定");
    pin.type = "button";
    pin.dataset.action = "pin-note";
    pin.setAttribute("aria-label", `${n.author}のメッセージをお知らせに固定`);
    head.append(el("span", "note-author", n.author), el("time", "note-time", formatTime(n.at)), pin, del);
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

export const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,image/gif";

// 画像の置き場（イラスト・キャラクターごと）の枠を作る。中身は renderGallery が入れる。
export function galleryPanel(kind, { title, hint, caption, empty }) {
  const section = el("section", "panel acc-panel gallery-panel");
  section.dataset.kind = kind;
  const list = el("ul", "design-list");
  list.dataset.kind = kind;
  const emptyText = el("p", "empty-message design-empty", empty);
  emptyText.dataset.kind = kind;
  const form = el("form", "note-form");
  form.dataset.kind = kind;
  form.noValidate = true;
  const field = (label, control) => {
    const wrap = el("label", "field");
    wrap.append(el("span", "", label), control);
    return wrap;
  };
  const input = (attrs) => Object.assign(document.createElement("input"), attrs);
  form.append(
    field("名前", input({ name: "author", type: "text", maxLength: 12, autocomplete: "off", placeholder: "名無し", value: loadAuthor() })),
    field("画像", input({ name: "file", type: "file", accept: IMAGE_ACCEPT })),
    field("一言", input({ name: "caption", type: "text", maxLength: 60, autocomplete: "off", placeholder: caption })),
  );
  const submit = el("button", "btn-primary", "アップロード");
  submit.type = "submit";
  form.append(submit);
  const error = el("p", "form-error design-error");
  error.setAttribute("role", "alert");
  error.hidden = true;
  section.append(el("h2", "", title), el("p", "side-hint", hint), list, emptyText, form, error);
  return section;
}

// 画像を、置き場（data-kind）ごとに振り分けて並べる
export function renderGallery(designs) {
  revoke();
  for (const list of document.querySelectorAll(".design-list[data-kind]")) {
    const kind = list.dataset.kind;
    const mine = designs.filter((d) => kindOf(d) === kind);
    // ストーリーボードはコマの順（古い順）、そのほかは新しい順
    list.replaceChildren(
      ...(kind.startsWith("board-") ? mine : mine.slice().reverse()).map((d) => {
          const li = el("li", "design");
          const button = el("button", "design-thumb");
          button.type = "button";
          button.dataset.id = d.id;
          button.setAttribute("aria-label", `画像「${d.caption || "無題"}」を開く`);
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
    for (const empty of document.querySelectorAll(`.design-empty[data-kind="${kind}"]`)) empty.hidden = mine.length > 0;
  }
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
