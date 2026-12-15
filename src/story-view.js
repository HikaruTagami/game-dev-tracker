// ストーリータブの画面。章 → 場面の順に、あらすじと未確定事項と「変更案」を並べる。
// 作者：本文を直接編集し、変更案を採用・却下できる。ほかの仲間：読んで、変更案を出せる。

import { CHARACTERS, CHAR_FIELDS, CHAPTERS, CONCEPT_SECTIONS, charKey, charOfKey, fieldMeta, isConceptKey, isStoryKey, AUTHOR_MAX, PENDING_MAX, REASON_MAX, SUMMARY_MAX, chapterKey, conceptKey, currentText, hasPending, openCount, proposalsFor, sceneKey, splitLines, validateStoryInput } from "./story.js";

import { galleryPanel, renderGallery } from "./side.js";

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
  const story = isStoryKey(key);
  form.append(field(propose ? (story ? "変更後のあらすじ" : "変更後の内容") : story ? "あらすじ" : "内容", textarea("summary", draft.summary, story ? 6 : fieldMeta(key)?.rows ?? 5, SUMMARY_MAX)));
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

// 章ごとのストーリーボード置き場。作り直しても入力中の内容が消えないよう、1度作った枠を使い回す。
const boardPanels = new Map();
const boardPanel = (index, chapterName) => {
  const kind = `board-${index + 1}`;
  if (!boardPanels.has(kind)) {
    const panel = galleryPanel(kind, { title: "ストーリーボード", hint: `「${chapterName}」の絵コンテです。コマの順に1枚ずつアップロードしてください（古い順に並びます）。押すと大きく表示します。`, caption: "例：1 墜落直後、暗い船内", empty: "まだストーリーボードはありません。" });
    panel.classList.add("board-panel");
    panel.querySelector("h2").replaceWith(el("h3", "", "ストーリーボード")); // 章の見出し(h2)の下なので h3
    boardPanels.set(kind, panel);
  }
  return boardPanels.get(kind);
};

export function renderStory() {
  if (!api) return;
  const state = api.state();
  const storyProposals = state.proposals.filter((p) => isStoryKey(p.key));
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
        section.append(head, renderItem(chapterKey(chapter.name), state), boardPanel(CHAPTERS.indexOf(chapter), chapter.name));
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
  renderGallery(state.designs);
}

// コンセプトタブ：世界観のカードと、キャラクターごとの欄
const ROLE_TEXT = (state) =>
  !state.shared
    ? "ログインして共有を使うと、ここに書いてまとめられます。画像のアップロードは、ログインなしでも使えます。"
    : state.owner
      ? "あなたは作者です。本文を直接編集でき、仲間の変更案を採用・却下できます。"
      : "変更したい点は、各項目の「変更案を出す」から送れます。作者が採用すると、本文に反映されます。";

const openIn = (state, test) => openCount(state.proposals.filter((p) => test(p.key)));

function card(key, title, hint, state, extra = "") {
  const section = el("section", `panel acc-panel concept-card ${extra}`.trim());
  section.dataset.key = key;
  const head = el("h2", "", title);
  countBadge(head, openFor(state, key));
  section.append(head, renderItem(key, state, hint));
  return section;
}

export function renderConcept() {
  if (!api) return;
  const state = api.state();
  const { sub, char } = state.concept;
  const worldOpen = openIn(state, (k) => k.startsWith("concept:"));
  $("#concept-role").textContent = ROLE_TEXT(state);
  $("#concept-open-count").textContent = state.shared ? (worldOpen ? `検討中の変更案：${worldOpen}件` : "検討中の変更案はありません。") : "";
  $("#char-role").textContent = ROLE_TEXT(state);

  // 子タブ・キャラクタータブの件数と、保存した名前
  const mark = (selector, n) => {
    const b = $(selector);
    b.textContent = n ? String(n) : "";
    b.hidden = !n;
  };
  mark("#subbadge-world", state.shared ? worldOpen : 0);
  mark("#subbadge-chars", state.shared ? openIn(state, (k) => k.startsWith("char:")) : 0);
  for (const c of CHARACTERS) {
    mark(`#charbadge-${c.id}`, state.shared ? openIn(state, (k) => charOfKey(k) === c.id) : 0);
    const saved = state.rows.find((r) => r.key === charKey(c.id, "name"))?.summary.split("\n")[0] ?? "";
    $(`#charname-${c.id}`).textContent = saved;
  }

  if (sub === "world") {
    const body = $("#concept-body");
    keepingFocus(body, () => body.replaceChildren(...(state.shared ? CONCEPT_SECTIONS.map((sec) => card(`concept:${sec.id}`, sec.title, sec.hint, state)) : [])));
  } else if (sub === "chars") {
    const body = $("#char-body");
    const info = CHARACTERS.find((c) => c.id === char) ?? CHARACTERS[0];
    body.style.setProperty("--acc", info.color);
    keepingFocus(body, () => body.replaceChildren(...(state.shared ? CHAR_FIELDS.map((f) => card(charKey(info.id, f.id), f.title, f.hint, state, `field-${f.id}`)) : [])));
  }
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
