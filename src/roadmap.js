// 進捗タブ：ロードマップ（丸10個の一本道）と、場面ごとの詳細。

import { CATEGORIES, NODES } from "./data.js";
import { iconSvg } from "./icons.js";
import { renderList, replay } from "./ui.js";

const $ = (selector) => document.querySelector(selector);
const el = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text ?? "" });

// 丸の位置（手描きのスケッチをもとにした座標）。幅が広い画面と、スマホ用の縦長の2種類。
const LAYOUTS = {
  wide: { w: 1000, h: 810, pts: [[121, 190], [325, 120], [533, 205], [730, 95], [936, 270], [749, 440], [557, 405], [350, 485], [145, 465], [76, 650]] },
  tall: { w: 360, h: 1140, pts: NODES.map((_, i) => [i % 2 ? 270 : 90, 70 + i * 104 + (i % 2 ? 14 : 0)]) },
};

const layoutFor = () => (window.matchMedia("(max-width: 720px)").matches ? "tall" : "wide");

// 丸の状態。タスクが無ければ empty、全部完了なら cleared、着手済みなら active、それ以外は todo。
const nodeState = (s) => (s.total === 0 ? "empty" : s.done === s.total ? "cleared" : s.done + s.doing > 0 ? "active" : "todo");

export function renderRoadmap(stats, onOpen) {
  const key = layoutFor();
  const { w, h, pts } = LAYOUTS[key];
  const root = $("#roadmap");
  root.dataset.layout = key;
  root.style.aspectRatio = `${w} / ${h}`;

  const states = NODES.map((n) => nodeState(stats.byNode[n.id]));
  // 「現在地」：まだ終わっていない最初の場面
  const current = states.findIndex((s) => s !== "cleared" && s !== "empty");

  const svgNs = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNs, "svg");
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.setAttribute("class", "roadmap-lines");
  svg.setAttribute("aria-hidden", "true");
  pts.slice(0, -1).forEach((p, i) => {
    const line = document.createElementNS(svgNs, "polyline");
    line.setAttribute("points", `${p} ${pts[i + 1]}`);
    line.setAttribute("class", `road ${states[i] === "cleared" ? "road-done" : ""}`);
    svg.append(line);
  });

  const nodes = NODES.map((node, i) => {
    const s = stats.byNode[node.id];
    const li = el("li", "roadmap-item");
    li.style.left = `${(pts[i][0] / w) * 100}%`;
    li.style.top = `${(pts[i][1] / h) * 100}%`;

    const button = el("button", `node node-${states[i]}${i === current ? " is-current" : ""}`);
    button.type = "button";
    button.dataset.node = node.id;
    button.style.setProperty("--p", s.rate);
    button.setAttribute(
      "aria-label",
      `場面${node.id}「${node.title}」。${s.total ? `${s.total}件中${s.done}件完了、進捗${s.rate}%` : "タスクなし"}${s.overdue ? `、期限切れ${s.overdue}件` : ""}${i === current ? "。現在地" : ""}`,
    );
    button.innerHTML = `<span class="node-face">${iconSvg(node.icon)}</span><span class="node-bar"></span>`;
    const wrap = el("span", "node-wrap");
    wrap.append(button);
    if (s.overdue) wrap.append(el("span", "node-alert", s.overdue));

    const label = el("span", "node-label");
    label.append(el("span", "node-name", node.title), el("span", "node-count", s.total ? `${s.done}/${s.total}` : "未設定"));
    li.append(wrap, label);
    return li;
  });

  const list = el("ol", "roadmap-nodes");
  list.append(...nodes);
  root.replaceChildren(svg, list);
  list.onclick = (event) => {
    const button = event.target.closest(".node");
    if (button) onOpen(Number(button.dataset.node));
  };
}

// ---- 場面の詳細 ----

// 場面の詳細画面を描く。nodeTasks はその場面の全タスク、shown は画面に出すタスク（並べ替え・絞り込み済み）。
export function renderNodeDetail(node, stats, nodeTasks, shown, { today, flash, hideDone }) {
  const s = stats.byNode[node.id];
  $("#node-icon").innerHTML = iconSvg(node.icon);
  $("#node-chapter").textContent = `${node.chapter}　場面${node.id}`;
  $("#node-title").textContent = node.title;
  $("#node-summary").textContent = node.summary;

  const bar = $("#node-bar");
  bar.replaceChildren(
    ...["done", "doing", "todo"].flatMap((kind) => (s[kind] ? [Object.assign(el("span", `meter-part meter-${kind}`), { style: `flex:${s[kind]}` })] : [])),
  );
  bar.setAttribute("aria-label", `完了${s.done}件、作業中${s.doing}件、未着手${s.todo}件`);
  $("#node-stats").textContent = s.total
    ? `完了 ${s.done} / ${s.total}（${s.rate}%）　作業中 ${s.doing}　未着手 ${s.todo}${s.overdue ? `　期限切れ ${s.overdue}` : ""}`
    : "タスクはまだありません。";

  // カテゴリー別の完了数
  const rows = CATEGORIES.map((c) => {
    const all = nodeTasks.filter((t) => t.category === c.value);
    return { label: c.label, total: all.length, done: all.filter((t) => t.status === "done").length };
  }).filter((r) => r.total);
  $("#node-cats").replaceChildren(
    ...rows.map((r) => {
      const row = el("div", "cat-row");
      const fill = el("span", "cat-fill");
      fill.style.width = `${(r.done / r.total) * 100}%`;
      const track = el("span", "cat-track");
      track.append(fill);
      row.append(el("span", "cat-name", r.label), track, el("span", "cat-num", `${r.done}/${r.total}`));
      return row;
    }),
  );

  $("#node-pending-box").hidden = node.pending.length === 0;
  $("#node-pending").replaceChildren(...node.pending.map((text) => el("li", "", text)));

  renderList($("#node-list"), shown, { today, flash });
  $("#node-empty").hidden = shown.length > 0;
  $("#node-empty").textContent = s.total && hideDone ? "未完了のタスクはありません。" : "この場面のタスクはまだありません。";
}

export function focusNodeTitle() {
  const title = $("#node-title");
  title.focus({ preventScroll: true });
  replay($("#map-detail"), "enter");
}
