// 起動口。画面ごとのファイルを読み込んで、つなげる。
//   state.js      共有する状態      route.js     URLとタブ        render.js   描き直し
//   tasks-ui.js   タスクの操作      chat.js      チャット         designs-ui.js 画像
//   story-ui.js   ストーリー・コンセプトの共有   sync.js  ログイン・共有・起動

import "./style.css";
import { CATEGORIES, NODES, PRIORITIES, SORTS, STATUSES } from "./data.js";
import { iconSvg } from "./icons.js";
import { fillSelect } from "./ui.js";
import { $ } from "./state.js";
import { initNavigation } from "./route.js";
import { render } from "./render.js";
import "./tasks-ui.js";
import { initChat } from "./chat.js";
import { initDesigns } from "./designs-ui.js";
import { initStoryTab } from "./story-ui.js";
import { initAbout } from "./about.js";
import { start } from "./sync.js";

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

for (const span of document.querySelectorAll("[data-icon]")) span.innerHTML = iconSvg(span.dataset.icon);

initNavigation(render);
initChat();
initDesigns();
initStoryTab();
initAbout();
start();
