// storage.js
// localStorage（ブラウザの中にデータを保存する仕組み）の読み書きだけを担当するファイルです。
// localStorage は文字列しか保存できないので、JSON.stringify / JSON.parse で変換します。

import { sanitizeTasks } from "./tasks.js";

// 保存するときの名前（キー）。他のアプリと重ならないよう、アプリ名をつけています。
export const STORAGE_KEY = "game-dev-tracker:tasks";

// 読み込みに失敗したデータを、念のため残しておく場所
const BACKUP_KEY = `${STORAGE_KEY}:broken`;

// 保存データの形式の版。将来、データの形を変えるときの目印になります。
const DATA_VERSION = 1;

// 保存されているタスクを読み込んで、配列で返します。
// 何も保存されていない・壊れている場合は、空の配列を返します。
export function loadTasks() {
  let raw;

  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    // プライベートモードなどで、localStorage 自体が使えない場合
    console.warn("localStorage を読み込めませんでした:", error);
    return [];
  }

  if (raw === null) {
    return []; // まだ何も保存されていない（初回起動）
  }

  try {
    const data = JSON.parse(raw);
    // { version, tasks: [...] } の形を基本にしつつ、配列だけの形も受け付ける
    const list = Array.isArray(data) ? data : data?.tasks;
    if (!Array.isArray(list)) {
      throw new Error("保存データの形式が正しくありません");
    }
    return sanitizeTasks(list);
  } catch (error) {
    console.warn("保存データを読み込めなかったため、空の状態で始めます:", error);
    backupBrokenData(raw);
    return [];
  }
}

// タスクの配列を保存します。成功したら true、失敗したら false を返します。
export function saveTasks(tasks) {
  try {
    const data = { version: DATA_VERSION, tasks };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (error) {
    // 容量オーバーや、保存が禁止されている場合など
    console.error("タスクを保存できませんでした:", error);
    return false;
  }
}

// 壊れたデータを別のキーに残します。（次の保存で上書きされて消えてしまうのを防ぐため）
function backupBrokenData(raw) {
  try {
    localStorage.setItem(BACKUP_KEY, raw);
  } catch (error) {
    // バックアップできなくても、アプリの動作には影響しない
  }
}
