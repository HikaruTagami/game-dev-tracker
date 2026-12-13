// 共有（ログイン・読み込み・更新）：ログイン画面、共有データの取得、ログアウト時の片づけ、起動。

import { findTaskIndex } from "./tasks.js";
import { STORAGE_KEY, loadTasks } from "./storage.js";
import { NOTES_KEY, loadNotes } from "./notes.js";
import { cloudConfigured, connectCloud } from "./cloud.js";
import { closeDesign, renderGallery } from "./side.js";
import { applyStory } from "./story.js";
import { closeStoryEditor } from "./story-view.js";
import { closeEditDialog, showToast } from "./ui.js";
import { $, app, hooks } from "./state.js";
import { render } from "./render.js";
import { drawNotes } from "./chat.js";
import { refreshDesigns } from "./designs-ui.js";
import { pullOwner, pullProposals, pullStory } from "./story-ui.js";

export const pullTasks = async () => {
  app.tasks = await app.cloud.listTasks();
  render();
  if (app.editingId !== null && findTaskIndex(app.tasks, app.editingId) === -1) closeEditDialog();
};
const pullNotes = async () => {
  app.notes = await app.cloud.listNotes();
  drawNotes({ scroll: true });
};

export async function pullAll() {
  if (!app.session) return;
  try {
    await Promise.all([pullTasks(), pullNotes(), refreshDesigns(), pullOwner().then(() => Promise.all([pullStory(), pullProposals()]))]);
  } catch (error) {
    console.warn("共有データを読み込めませんでした", error);
    showToast("共有データを読み込めませんでした。");
  }
}

let refreshTimer = 0;
function scheduleRefresh(table) {
  if (!app.session) return;
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => ({ tasks: pullTasks, notes: pullNotes, designs: refreshDesigns, story: pullStory, story_proposals: pullProposals })[table]?.().catch(() => {}), 300);
}

export function updateAuthUi() {
  $("#auth-box").hidden = !app.session;
  $("#auth-state").textContent = app.session ? `共有中：${app.session.user.email}` : "";
  $("#auth-button").textContent = "ログアウト";
  $("#note-hint").textContent = app.session ? "チーム全員に共有されます。" : "この端末のブラウザ内にだけ保存されます。";
  $("#import-local").hidden = !(app.session && loadTasks().length);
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
  app.tasks = [];
  app.notes = [];
  app.editingId = null;
  closeEditDialog();
  closeDesign();
  app.designs = [];
  app.storyRows = [];
  app.proposals = [];
  app.owner = false;
  applyStory(app.storyRows);
  closeStoryEditor();
  for (const id of ["#story-body", "#concept-body", "#char-body", "#task-list"]) $(id).replaceChildren();
  render();
  drawNotes();
  renderGallery(app.designs);
  updateAuthUi();
  gateMessage("");
  showGate("form");
}

async function handleSession(next) {
  if (next && !app.session) {
    app.session = next;
    await unlock();
  } else if (!next && app.session) {
    app.session = null;
    lock();
  } else {
    app.session = next;
  }
}

let cooldownTimer = null;
function startCooldown(seconds) {
  const button = $("#gate-send");
  clearInterval(cooldownTimer);
  let left = seconds;
  const tick = () => {
    button.disabled = left > 0;
    button.textContent = left > 0 ? `もう一度送る（${left}秒後）` : "コードを再送する";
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
    await app.cloud.sendLoginLink(email);
    $("#gate-code-box").hidden = false;
    gateMessage("メールを送りました。届いた数字のコードを入力してください。", true);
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
    await app.cloud.verifyLoginCode(email, code);
  } catch {
    gateMessage("コードが違うか、期限が切れています。");
  }
});

$("#auth-button").addEventListener("click", () => app.cloud.signOut());

async function boot() {
  showGate("connecting");
  const failed = /error_code=|error=access_denied/.test(location.search + location.hash);
  try {
    app.cloud = await connectCloud();
    app.session = await app.cloud.getSession();
  } catch (error) {
    console.warn("共有サービスに接続できませんでした", error);
    app.cloud = null;
    return showGate("error");
  }
  if (location.search.includes("code=") || failed) history.replaceState(null, "", location.pathname + location.hash);
  app.cloud.onSession(handleSession);
  app.cloud.subscribe(scheduleRefresh);
  setInterval(() => document.visibilityState === "visible" && app.session && !app.cloud.isBusy() && pullAll(), 30000);
  if (app.session) return void (await unlock());
  showGate("form");
  if (failed) gateMessage("リンクの期限が切れているか、すでに使われています。もう一度送ってください。");
}

// 日付をまたいだあとにタブへ戻ったときや、別のタブでの変更を反映する
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  render();
  if (app.session) pullAll();
  // 別のタブでログインしたのに、この画面に知らせが届かなかったときの保険
  else if (app.cloud) app.cloud.getSession().then((next) => next && handleSession(next)).catch(() => {});
});
window.addEventListener("storage", (event) => {
  if (cloudConfigured) return; // 共有を使う設定のときは、この端末の保存は見ない
  if (event.key === NOTES_KEY) {
    app.notes = loadNotes();
    drawNotes({ scroll: true });
    return;
  }
  if (event.key !== null && event.key !== STORAGE_KEY) return;
  app.tasks = loadTasks();
  render();
  if (app.editingId !== null && findTaskIndex(app.tasks, app.editingId) === -1) closeEditDialog();
});

// 起動：共有を使う設定ならログイン画面から、そうでなければ、この端末だけで始める
export function start() {
  if (cloudConfigured) return void boot();
  updateAuthUi();
  render();
  drawNotes({ scroll: true });
  refreshDesigns();
}

hooks.pullAll = pullAll;
