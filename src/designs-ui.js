// 画像（デザイン案・確定イラスト・キャラクターのデザイン画）：置き場の組み立て・アップロード・削除。

import { CHARACTERS } from "./story.js";
import { DESIGN_LIMIT, listDesigns, newDesign, prepareImage, putDesign, removeDesign } from "./gallery.js";
import { cloudConfigured } from "./cloud.js";
import { loadAuthor, saveAuthor } from "./notes.js";
import { closeDesign, galleryPanel, openDesign, renderGallery } from "./side.js";
import { showToast } from "./ui.js";
import { $, app, channel } from "./state.js";

export async function refreshDesigns() {
  try {
    app.designs = app.session ? await app.cloud.listDesigns() : await listDesigns();
  } catch {
    app.designs = [];
    showToast("画像の保存領域を開けませんでした。");
  }
  renderGallery(app.designs);
}
channel?.addEventListener("message", () => !cloudConfigured && refreshDesigns());


// 画像の置き場を組み立てて、操作をつなぐ
export function initDesigns() {
  const illustHost = $("#concept-illust");
  illustHost.append(galleryPanel("illust", { title: "確定イラスト", hint: "完成・確定したイラストを、ファイルでアップロードします。検討中の画像は「デザイン案」へ。押すと大きく表示します。", caption: "例：タイトル画面の背景（確定）", empty: "まだ確定イラストはありません。" }));
  for (const c of CHARACTERS) {
    const host = document.createElement("div");
    host.dataset.char = c.id;
    host.style.setProperty("--acc", c.color);
    host.append(galleryPanel(`char-${c.id}`, { title: `${c.title}のキャラクターデザイン`, hint: "確定したデザイン画（正面・全身・表情など）をアップロードします。押すと大きく表示します。", caption: "例：正面・全身（確定）", empty: "まだデザイン画はありません。" }));
    $("#char-galleries").append(host);
  }
  for (const input of document.querySelectorAll("#view-concept form[data-kind] [name=author]")) input.value = loadAuthor();

  // コンセプト・ストーリーの両タブで、アップロードと画像を開く操作を受け付ける
  const roots = [$("#view-concept"), $("#view-story")];
  const onRoots = (type, handler) => roots.forEach((root) => root.addEventListener(type, handler));

  onRoots("submit", async (event) => {
    const form = event.target.closest("form[data-kind]");
    if (!form) return;
    event.preventDefault();
    const kind = form.dataset.kind;
    const error = form.nextElementSibling;
    const fileInput = form.elements.file;
    const setError = (message) => {
      error.textContent = message;
      error.hidden = message === "";
      fileInput.setAttribute("aria-invalid", String(message !== ""));
    };
    const submit = form.querySelector("button[type=submit]");
    const file = fileInput.files[0];
    if (!file) return setError("画像を選んでください。");
    setError("");
    submit.disabled = true;
    try {
      if (app.designs.length >= DESIGN_LIMIT) throw new Error(`保存できるのは${DESIGN_LIMIT}枚までです。古い画像を削除してください。`);
      const blob = await prepareImage(file);
      const design = newDesign(blob, form.elements.caption.value, form.elements.author.value, new Date(), kind);
      saveAuthor(form.elements.author.value.trim());
      if (app.session) await app.cloud.addDesign(design);
      else await putDesign(design);
      form.reset();
      form.elements.author.value = loadAuthor();
      await refreshDesigns();
      channel?.postMessage("designs");
      showToast("画像を追加しました");
    } catch (e) {
      const known = e?.message?.includes("画像") || e?.message?.includes("まで");
      if (!known) console.error(e);
      setError(known ? e.message : "画像を保存できませんでした。");
    } finally {
      submit.disabled = false;
    }
  });

  onRoots("click", (event) => {
    const id = event.target.closest(".design-thumb")?.dataset.id;
    const design = app.designs.find((d) => d.id === id);
    if (design) openDesign(design);
  });

  $("#design-close").addEventListener("click", closeDesign);
  $("#design-dialog").addEventListener("close", closeDesign);
  $("#design-dialog").addEventListener("click", (event) => event.target === $("#design-dialog") && closeDesign());

  $("#design-delete").addEventListener("click", async () => {
    const removed = app.designs.find((d) => d.id === $("#design-delete").dataset.id);
    if (!removed) return;
    closeDesign();
    try {
      // 共有モードでは、消す前に画像を手元に取っておく（戻すときに、もう一度アップロードする）
      const saved = app.session ? await fetch(removed.url).then((r) => r.blob()).then((blob) => ({ ...removed, blob })).catch(() => null) : removed;
      await (app.session ? app.cloud.removeDesign(removed.id) : removeDesign(removed.id));
      await refreshDesigns();
      channel?.postMessage("designs");
      showToast("画像を削除しました", !saved ? {} : {
        actionLabel: "元に戻す",
        onAction: async () => {
          try {
            await (app.session ? app.cloud.addDesign(saved) : putDesign(saved));
            await refreshDesigns();
            channel?.postMessage("designs");
            showToast("元に戻しました");
          } catch {
            showToast("戻せませんでした。");
          }
        },
      });
    } catch {
      showToast("削除できませんでした。");
    }
  });
}
