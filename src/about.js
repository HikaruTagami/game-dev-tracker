// 「このゲームについて」：はじめて見る人向けの紹介と、くわしい資料への入口。
// 資料のファイルは、ログインした人だけが開ける保存場所に置く（作者が登録・差し替え）。

import { $, app } from "./state.js";
import { showToast } from "./ui.js";

const MAX_BYTES = 15 * 1024 * 1024;

function refresh() {
  const shared = !!app.session;
  $("#about-guide").hidden = !shared;
  $("#about-upload-box").hidden = !(shared && app.owner);
  $("#about-guide-note").textContent = shared ? "" : "ログインすると、資料を開けます。";
}

export function initAbout() {
  const dialog = $("#about-dialog");
  const close = () => dialog.open && dialog.close();

  $("#about-open").addEventListener("click", () => {
    refresh();
    dialog.showModal();
  });
  $("#about-close").addEventListener("click", close);
  let pressed = false;
  dialog.addEventListener("pointerdown", (event) => (pressed = event.target === dialog));
  dialog.addEventListener("click", (event) => event.target === dialog && pressed && close());

  // 資料を開く（期限つきの安全なリンクを作って、新しいタブで開く）
  $("#about-guide").addEventListener("click", async () => {
    const note = $("#about-guide-note");
    note.textContent = "資料を探しています…";
    try {
      const url = await app.cloud.getGuideUrl();
      note.textContent = url ? "" : "資料はまだ登録されていません。";
      if (url) window.open(url, "_blank", "noopener");
    } catch {
      note.textContent = "資料を開けませんでした。時間をおいて、もう一度お試しください。";
    }
  });

  // 作者だけが、資料を登録・差し替えられる
  $("#about-upload").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    if (!/\.(docx|pdf)$/i.test(file.name)) return void ($("#about-guide-note").textContent = "Word（.docx）か PDF のファイルを選んでください。");
    if (file.size > MAX_BYTES) return void ($("#about-guide-note").textContent = "ファイルが大きすぎます（15MBまで）。");
    try {
      await app.cloud.setGuide(file);
      $("#about-guide-note").textContent = "";
      showToast("資料を登録しました");
    } catch {
      $("#about-guide-note").textContent = "登録できませんでした。もう一度お試しください。";
    }
  });
}
