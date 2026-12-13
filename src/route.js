// 画面の切り替え（URLの # で管理：#/tasks, #/map, #/map/3, #/story, #/concept, #/concept/designs, #/chat）

import { NODES } from "./data.js";
import { CHARACTERS } from "./story.js";
import { $, app } from "./state.js";

const SUBS = ["chars", "illust", "designs"];

export function getRoute() {
  const [, tab, arg, arg2] = location.hash.match(/^#\/(tasks|map|story|concept|chat)(?:\/(\w+))?(?:\/(\w+))?$/) ?? [];
  const node = tab === "map" ? NODES.find((n) => n.id === Number(arg)) : undefined;
  const sub = tab === "concept" && SUBS.includes(arg) ? arg : "world";
  const char = CHARACTERS.some((c) => c.id === arg2) ? arg2 : "main";
  // ストーリーは、ログインして共有を使っているときだけ
  return { tab: tab === "story" && !app.session ? "tasks" : tab ?? "tasks", node, sub, char };
}

export const conceptHash = (sub, char) => (sub === "world" ? "#/concept" : sub === "chars" ? `#/concept/chars/${char}` : `#/concept/${sub}`);

// タブ・子タブ・キャラクタータブの操作
export function initNavigation(render) {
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
}
