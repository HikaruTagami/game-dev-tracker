// localStorage の読み書き。壊れたデータでもアプリが落ちないようにする。

import { sanitizeTasks } from "./tasks.js";

export const STORAGE_KEY = "game-dev-tracker:tasks";
const BROKEN_KEY = `${STORAGE_KEY}:broken`;

export function loadTasks() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return [];
    const data = JSON.parse(raw);
    const list = Array.isArray(data) ? data : data?.tasks;
    if (!Array.isArray(list)) throw new Error("保存データの形式が違います");
    return sanitizeTasks(list);
  } catch (error) {
    console.warn("保存データを読み込めませんでした。空の状態で始めます。", error);
    try {
      if (raw !== null) localStorage.setItem(BROKEN_KEY, raw); // 壊れたデータは消さずに退避
    } catch {
      /* 退避に失敗しても続行 */
    }
    return [];
  }
}

export function saveTasks(tasks) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, tasks }));
    return true;
  } catch (error) {
    console.error("タスクを保存できませんでした:", error);
    return false;
  }
}
