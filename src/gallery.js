// デザイン案の画像。ブラウザの IndexedDB（画像を入れられる保存領域）に保存する。
// いまはこの端末のブラウザ内だけで共有される。別の端末と共有するには、このファイルの保存部分をサーバー通信に置き換える。

const DB_NAME = "game-dev-tracker";
const STORE = "designs";
export const DESIGN_LIMIT = 200;
export const CAPTION_MAX = 60;
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const MAX_BYTES = 15 * 1024 * 1024;
const MAX_SIDE = 1600;
const KEEP_BYTES = 2 * 1024 * 1024;

const openDb = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

async function run(mode, action) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    tx.oncomplete = () => {
      db.close();
      resolve(request.result);
    };
    tx.onerror = tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export const listDesigns = async () => (await run("readonly", (s) => s.getAll())).sort((a, b) => a.at.localeCompare(b.at));
export const putDesign = (design) => run("readwrite", (s) => s.put(design));
export const removeDesign = (id) => run("readwrite", (s) => s.delete(id));

export const cleanCaption = (text) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, CAPTION_MAX);

// 画像の置き場所（種類）は、IDの先頭に入れる。例：illust_d-…（先頭がないものは「デザイン案」）
// 区切りは、保存先（Supabase Storage）のファイル名に使える「_」。以前の「~」も読めるようにしてある。
export const kindOf = (design) => design.id.match(/^([a-z0-9-]+)[_~]d-/)?.[1] ?? "idea";

export const newDesign = (blob, caption, author, now = new Date(), kind = "idea") => ({
  id: `${kind === "idea" ? "" : `${kind}_`}d-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
  caption: cleanCaption(caption),
  author: String(author ?? "").trim().slice(0, 12) || "名無し",
  at: now.toISOString(),
  blob,
});

// 保存する前に、画像の種類と大きさを確かめる。大きい画像は長辺 1600px に縮める（GIF はそのまま）。
export async function prepareImage(file) {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error("PNG・JPEG・WebP・GIF の画像を選んでください。");
  if (file.size > MAX_BYTES) throw new Error("画像が大きすぎます（15MBまで）。");
  if (file.type === "image/gif") return file;

  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("この画像は読み込めませんでした。");
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= KEEP_BYTES) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const type = file.type === "image/png" ? "image/png" : "image/jpeg";
  return (await new Promise((resolve) => canvas.toBlob(resolve, type, 0.88))) ?? file;
}
