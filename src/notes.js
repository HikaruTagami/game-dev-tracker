// 書置き（チームのメモ）。保存と検証だけを担当する。画面は side.js。
// いまは localStorage に保存するので、この端末のブラウザの中だけで共有される。
// 別の端末と共有するには、loadNotes / saveNotes をサーバー通信に置き換える。

export const NOTES_KEY = "game-dev-tracker:notes";
export const AUTHOR_KEY = "game-dev-tracker:author";
export const NOTE_MAX = 200;
export const AUTHOR_MAX = 12;
export const NOTES_LIMIT = 100;
export const DEFAULT_AUTHOR = "名無し";

// ピン止め（アナウンス）：ふつうの書置きと同じ置き場に、IDの先頭「pin~」で区別して入れる。
export const PIN_PREFIX = "pin~";
export const PIN_LIMIT = 5;
export const isPin = (note) => note.id.startsWith(PIN_PREFIX);

// ふつうの書置きは新しい100件まで。ピン止めは数えずに残す。
export function trimNotes(list) {
  const keep = new Set(list.filter((n) => !isPin(n)).slice(-NOTES_LIMIT));
  return list.filter((n) => isPin(n) || keep.has(n));
}

const clean = (text, max) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export function sanitizeNotes(list) {
  const cleaned = list
    .filter((n) => n && typeof n === "object")
    .map((n) => ({ id: String(n.id ?? ""), author: clean(n.author, AUTHOR_MAX) || DEFAULT_AUTHOR, text: clean(n.text, NOTE_MAX), at: typeof n.at === "string" ? n.at : "" }))
    .filter((n) => n.id && n.text);
  return trimNotes(cleaned);
}

export function loadNotes() {
  try {
    const data = JSON.parse(localStorage.getItem(NOTES_KEY) ?? "null");
    return Array.isArray(data?.notes) ? sanitizeNotes(data.notes) : [];
  } catch {
    return [];
  }
}

export function saveNotes(notes) {
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify({ version: 1, notes }));
    return true;
  } catch {
    return false;
  }
}

export const loadAuthor = () => {
  try {
    return clean(localStorage.getItem(AUTHOR_KEY), AUTHOR_MAX);
  } catch {
    return "";
  }
};

export const saveAuthor = (author) => {
  try {
    localStorage.setItem(AUTHOR_KEY, author);
  } catch {
    /* 名前を覚えられなくても続行 */
  }
};

export const validateNote = (text) => (clean(text, NOTE_MAX) === "" ? "メッセージを入力してください。" : "");

export function addNote(notes, author, text, now = new Date(), pinned = false) {
  const note = { id: `${pinned ? PIN_PREFIX : ""}n-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`, author: clean(author, AUTHOR_MAX) || DEFAULT_AUTHOR, text: clean(text, NOTE_MAX), at: now.toISOString() };
  return trimNotes([...notes, note]);
}

export const deleteNote = (notes, id) => notes.filter((n) => n.id !== id);

// 削除したメッセージを、元の時刻の位置へ戻す
export const restoreNote = (notes, note) =>
  notes.some((n) => n.id === note.id) ? notes : trimNotes([...notes, note].sort((a, b) => a.at.localeCompare(b.at)));
