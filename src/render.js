// 表示中の画面を描き直す。状態（state.js）を読んで、各画面の描画関数を呼ぶ。

import { NODES } from "./data.js";
import { DEFAULT_VIEW, applyView, computeStats, countOverdue, getTodayString, isViewFiltered } from "./tasks.js";
import { renderCharts } from "./charts.js";
import { renderStatus } from "./side.js";
import { focusNodeTitle, renderNodeDetail, renderRoadmap } from "./roadmap.js";
import { CHARACTERS, isConceptKey, isStoryKey, openCount } from "./story.js";
import { renderConcept, renderStory } from "./story-view.js";
import { renderHero, renderOverdueBadge, renderTasksView, replay, setBadge } from "./ui.js";
import { $, app } from "./state.js";
import { getRoute } from "./route.js";
import { updateChatBadge } from "./chat.js";

let shownKey = "";

const VIEWS = ["tasks", "map", "story", "concept", "chat"];

export function render(flash = {}) {
  const today = getTodayString();
  const stats = computeStats(app.tasks, today);
  const { tab, node, sub, char } = getRoute();

  renderHero(stats);
  renderStatus(app.tasks, stats, today);
  renderOverdueBadge(countOverdue(app.tasks, today), app.view.overdueOnly);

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
  $("#tab-story").hidden = !app.session;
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
  setBadge("#badge-story", app.session ? openCount(app.proposals.filter((p) => isStoryKey(p.key))) : 0);
  setBadge("#badge-concept", app.session ? openCount(app.proposals.filter((p) => isConceptKey(p.key))) : 0);
  updateChatBadge();

  if (tab === "story") {
    renderStory();
  } else if (tab === "concept") {
    renderConcept();
  } else if (tab === "tasks") {
    renderTasksView(applyView(app.tasks, app.view, today), { today, flash, totalCount: app.tasks.length, isFiltered: isViewFiltered(app.view) });
  } else if (tab === "map" && node) {
    const nodeTasks = app.tasks.filter((t) => t.node === node.id);
    const shown = applyView(nodeTasks, { ...DEFAULT_VIEW, hideDone: app.nodeHideDone, sort: "priority" }, today);
    renderNodeDetail(node, stats, nodeTasks, shown, { today, flash, hideDone: app.nodeHideDone });
    $("#node-hide-done").checked = app.nodeHideDone;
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
