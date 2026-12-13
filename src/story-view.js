// ストーリータブの画面。章 → 場面の順に、あらすじと未確定事項と「変更案」を並べる。
// 作者：本文を直接編集し、変更案を採用・却下できる。ほかの仲間：読んで、変更案を出せる。

import { CHAPTERS, CONCEPT_SECTIONS, AUTHOR_MAX, PENDING_MAX, REASON_MAX, SUMMARY_MAX, chapterKey, conceptKey, currentText, hasPending, openCount, proposalsFor, sceneKey, splitLines, validateStoryInput } from "./story.js";

const $ = (selector) => document.querySelector(selector);
const el = (tag, className, text) => Object.assign(document.createElement(tag), { className: className ?? "", textContent: text ?? "" });

const pad = (n) => String(n).padStart(2, "0");
const formatTime = (iso) => {
  const d = new Date(iso);
  return iso && !Number.isNaN(d.getTime()) ? `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}` : "";
};

let api = null; // main.js から渡される：state() と、保存・提案・採否の操作
let draft = null; // 開いている入力欄 { key, mode: "edit" | "propose", summary, pending, reason, author, error }


function button(label, action, className = "btn-text", extra = {}) {
  const b = el("button", className, label);
  b.type = "button";
  b.dataset.action = action;
  Object.assign(b.dataset, extra);
  return b;
}

function field(label, control) {
  const wrap = el("label", "field");
  wrap.append(el("span", "", label), control);
  return wrap;
}

function textarea(name, value, rows, max) {
  const t = Object.assign(document.createElement("textarea"), { name, value, rows, maxLength: max });
  return t;
}

function editor(key, state) {
  const form = el("form", "story-editor");
  form.noValidate = true;
  form.dataset.key = key;
  const propose = draft.mode === "propose";
  if (propose) {
    const author = Object.assign(document.createElement("input"), { name: "author", type: "text", value: draft.author, maxLength: AUTHOR_MAX, placeholder: "名無し" });
    form.append(field("名前", author));
  }
  form.append(field(propose ? "変更後のあらすじ" : "あらすじ", textarea("summary", draft.summary, 6, SUMMARY_MAX)));
  if (hasPending(key)) form.append(field("未確定事項（1行に1つ）", textarea("pending", draft.pending, 3, PENDING_MAX)));
  if (propose) form.append(field("変更したい理由", Object.assign(document.createElement("input"), { name: "reason", type: "text", value: draft.reason, maxLength: REASON_MAX, placeholder: "例：Aの動機をもう少し早く見せたい" })));
  if (draft.error) {
    const error = el("p", "form-error", draft.error);
    error.setAttribute("role", "alert");
    form.append(error);
  }
  const actions = el("div", "dialog-actions");
  const submit = el("button", "btn-primary", propose ? "変更案を出す" : "保存する");
  submit.type = "submit";
  actions.append(button("やめる", "cancel", "btn-secondary"), submit);
  form.append(actions);
  return form;
}

function proposalItem(p, state) {
  const item = el("li", `story-proposal is-${p.status}`);
  item.dataset.id = p.id;
  const head = el("div", "story-proposal-head");
  const status = { open: "検討中", adopted: "採用", rejected: "却下" }[p.status];
  head.append(el("span", `story-status status-${p.status}`, status), el("span", "story-proposal-author", p.author), el("span", "story-meta", formatTime(p.status === "open" ? p.created_at : p.decided_at ?? p.created_at)));
  item.append(head);
  if (p.reason) item.append(el("p", "story-proposal-reason", `理由：${p.reason}`));
  item.append(el("p", "story-summary", p.summary));
  if (p.pending) {
    const list = el("ul", "story-pending-list");
    list.append(...splitLines(p.pending).map((t) => el("li", "", t)));
    item.append(list);
  }
  if (p.status === "open") {
    const actions = el("div", "story-actions");
    if (state.owner) actions.append(button("採用する", "adopt", "btn-primary"), button("却下する", "reject", "btn-secondary"));
    if (state.owner || (p.user_id && p.user_id === state.userId)) actions.append(button("取り下げる", "withdraw"));
    if (actions.children.length) item.append(actions);
  }
  return item;
}

// 章・場面の1項目（本文・操作・入力欄・変更案）
function renderItem(key, state, emptyText = "まだ書かれていません。") {
  const wrap = el("div", "story-item");
  wrap.dataset.key = key;
  const text = currentText(state.rows, key);
  wrap.append(el("p", text.summary ? "story-summary" : "story-summary is-empty", text.summary || emptyText));
  if (hasPending(key)) {
    const pending = splitLines(text.pending);
    if (pending.length) {
      const box = el("div", "story-pending");
      const list = el("ul", "story-pending-list");
      list.append(...pending.map((t) => el("li", "", t)));
      box.append(el("h4", "", "未確定事項"), list);
      wrap.append(box);
    }
  }
  if (text.row?.updated_by) wrap.append(el("p", "story-meta", `更新：${text.row.updated_by}　${formatTime(text.row.updated_at)}`));

  if (draft?.key === key) wrap.append(editor(key, state));
  else {
    const actions = el("div", "story-actions");
    actions.append(state.owner ? button("本文を編集", "edit", "btn-secondary") : button("変更案を出す", "propose", "btn-secondary"));
    wrap.append(actions);
  }

  const { open, decided } = proposalsFor(state.proposals, key);
  if (open.length) {
    const list = el("ul", "story-proposals");
    list.append(...open.map((p) => proposalItem(p, state)));
    wrap.append(el("h4", "story-sub", `検討中の変更案（${open.length}）`), list);
  }
  if (decided.length) {
    const details = el("details", "story-history");
    const list = el("ul", "story-proposals");
    list.append(...decided.map((p) => proposalItem(p, state)));
    details.append(el("summary", "", `過去の変更案（${decided.length}）`), list);
    wrap.append(details);
  }
  return wrap;
}

// 入力中の欄に更新が入っても、カーソル位置を保つ
function keepingFocus(container, build) {
  const active = document.activeElement;
  const keep = active?.closest?.(".story-editor") && container.contains(active) ? { key: active.closest(".story-editor").dataset.key, name: active.name, start: active.selectionStart, end: active.selectionEnd } : null;
  build();
  if (!keep) return;
  const target = container.querySelector(`.story-editor[data-key="${keep.key}"] [name="${keep.name}"]`);
  if (!target) return;
  target.focus();
  if (keep.start != null) target.setSelectionRange(keep.start, keep.end);
}

const countBadge = (heading, n) => n && heading.append(" ", el("span", "count", `変更案 ${n}`));
const openFor = (state, key) => openCount(state.proposals.filter((p) => p.key === key));

export function renderStory() {
  if (!api) return;
  const state = api.state();
  const storyProposals = state.proposals.filter((p) => !p.key.startsWith("concept:"));
  const total = openCount(storyProposals);
  $("#story-role").textContent = state.owner
    ? "あなたは作者です。本文を直接編集でき、仲間の変更案を採用・却下できます。"
    : "変更したい点は、各項目の「変更案を出す」から送れます。作者が採用すると、本文に反映されます。";
  $("#story-open-count").textContent = total ? `検討中の変更案：${total}件` : "検討中の変更案はありません。";

  const body = $("#story-body");
  keepingFocus(body, () =>
    body.replaceChildren(
      ...CHAPTERS.map((chapter) => {
        const section = el("section", "panel story-chapter");
        const head = el("h2", "", chapter.name);
        countBadge(head, openFor(state, chapterKey(chapter.name)));
        section.append(head, renderItem(chapterKey(chapter.name), state));
        for (const node of chapter.nodes) {
          const scene = el("article", "story-scene");
          const title = el("h3", "", `場面${node.id}　${node.title}`);
          countBadge(title, openFor(state, sceneKey(node.id)));
          scene.append(title, renderItem(sceneKey(node.id), state));
          section.append(scene);
        }
        return section;
      }),
    ),
  );
}

// コンセプトタブ：項目ごとのカード
export function renderConcept() {
  if (!api) return;
  const state = api.state();
  const total = openCount(state.proposals.filter((p) => p.key.startsWith("concept:")));
  $("#concept-role").textContent = !state.shared
    ? "ログインして共有を使うと、ここにコンセプトをまとめられます。"
    : state.owner
      ? "あなたは作者です。本文を直接編集でき、仲間の変更案を採用・却下できます。"
      : "変更したい点は、各項目の「変更案を出す」から送れます。作者が採用すると、本文に反映されます。";
  $("#concept-open-count").textContent = state.shared ? (total ? `検討中の変更案：${total}件` : "検討中の変更案はありません。") : "";

  const body = $("#concept-body");
  keepingFocus(body, () =>
    body.replaceChildren(
      ...(state.shared
        ? CONCEPT_SECTIONS.map((sec) => {
            const card = el("section", "panel concept-card");
            card.dataset.id = sec.id;
            const head = el("h2", "", sec.title);
            countBadge(head, openFor(state, conceptKey(sec.id)));
            card.append(head, renderItem(conceptKey(sec.id), state, sec.hint));
            return card;
          })
        : []),
    ),
  );
}

function openEditor(key, mode) {
  const state = api.state();
  const text = currentText(state.rows, key);
  draft = { key, mode, summary: text.summary, pending: text.pending, reason: "", author: state.author, error: "" };
  redraw();
  document.querySelector(`.story-editor[data-key="${key}"] [name=summary]`)?.focus();
}

export function initStory(handlers) {
  api = handlers;
  for (const root of [$("#view-story"), $("#view-concept")]) bind(root);
}

function bind(root) {
  root.addEventListener("input", (event) => {
    const { name, value } = event.target;
    if (draft && name in draft) draft[name] = value;
  });

  root.addEventListener("click", async (event) => {
    const target = event.target.closest("[data-action]");
    if (!target) return;
    const action = target.dataset.action;
    const key = target.closest(".story-item")?.dataset.key;
    const id = target.closest(".story-proposal")?.dataset.id;
    if (action === "edit" || action === "propose") return openEditor(key, action === "edit" ? "edit" : "propose");
    if (action === "cancel") {
      draft = null;
      return redraw();
    }
    if (id && ["adopt", "reject", "withdraw"].includes(action)) await api[action](id);
  });

  root.addEventListener("submit", async (event) => {
    const form = event.target.closest(".story-editor");
    if (!form || !draft) return;
    event.preventDefault();
    const propose = draft.mode === "propose";
    draft.error = validateStoryInput(draft, { needReason: propose }) ?? "";
    if (draft.error) return redraw();
    const { key } = draft;
    const data = { summary: draft.summary, pending: draft.pending, reason: draft.reason, author: draft.author };
    draft = null;
    await (propose ? api.propose(key, data) : api.save(key, data));
  });
}

// いま開いている画面（ストーリー／コンセプト）だけ描き直す
function redraw() {
  if (!$("#view-story").hidden) renderStory();
  if (!$("#view-concept").hidden) renderConcept();
}

// 作者が本文を書き換えて保存したときなど、入力欄を閉じる
export const closeStoryEditor = () => {
  draft = null;
};
