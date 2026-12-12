// タスクのデータ処理（画面・localStorage には触れない）。関数は元の配列を書き換えず、新しい配列を返す。

import { CATEGORIES, NODES, PRIORITIES, SEED_TASKS, STATUSES } from "./data.js";

export const TITLE_MAX = 100;

export const getLabel = (options, value) => options.find((o) => o.value === value)?.label ?? value;
const isOption = (options, value) => options.some((o) => o.value === value);
const isDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const isDateTime = (s) => typeof s === "string" && !Number.isNaN(Date.parse(s));
const isNode = (n) => Number.isInteger(n) && n >= 1 && n <= NODES.length;

// ---- 作成・検証 ----

export function createTask({ title, category, priority, dueDate = "", node = 0 }) {
  return {
    id: crypto.randomUUID(),
    title: title.trim(),
    category,
    priority,
    status: "todo",
    dueDate,
    node: Number(node) || 0,
    createdAt: new Date().toISOString(),
    completedAt: "",
  };
}

// 入力が正しければ ""、間違っていればエラー文を返す。
export function validateInput({ title }) {
  const text = title.trim();
  if (!text) return "タイトルを入力してください。";
  if (text.length > TITLE_MAX) return `タイトルは${TITLE_MAX}文字以内で入力してください。`;
  return "";
}

// ---- 追加・更新・削除 ----

export const addTask = (tasks, task) => [...tasks, task];
export const findTaskIndex = (tasks, id) => tasks.findIndex((t) => t.id === id);
export const deleteTask = (tasks, id) => tasks.filter((t) => t.id !== id);

export function insertTaskAt(tasks, task, index) {
  const at = Math.min(Math.max(index, 0), tasks.length);
  return [...tasks.slice(0, at), task, ...tasks.slice(at)];
}

export function updateTask(tasks, id, changes) {
  return tasks.map((task) => {
    if (task.id !== id) return task;
    const next = { ...task, ...changes, id: task.id, createdAt: task.createdAt };
    if (typeof next.title === "string") next.title = next.title.trim();
    next.node = Number(next.node) || 0;
    if (next.status !== task.status) next.completedAt = next.status === "done" ? new Date().toISOString() : "";
    return next;
  });
}

export function toggleDone(tasks, id) {
  const task = tasks.find((t) => t.id === id);
  return task ? updateTask(tasks, id, { status: task.status === "done" ? "doing" : "done" }) : tasks;
}

// サンプルタスク（シナリオ資料の制作タスク）を追加する。取り込み済みのものは重複させない。
export function importSeedTasks(tasks) {
  const have = new Set(tasks.map((t) => t.id));
  const base = Date.now();
  const added = SEED_TASKS.map(([node, category, priority, title], i) => ({
    id: `seed-${i + 1}`,
    title,
    category,
    priority,
    status: "todo",
    dueDate: "",
    node,
    createdAt: new Date(base + i).toISOString(),
    completedAt: "",
  })).filter((t) => !have.has(t.id));
  return { tasks: [...tasks, ...added], count: added.length };
}

// ---- 保存データの検査（壊れた・書き換えられたデータ対策） ----

function normalize(raw) {
  if (typeof raw !== "object" || raw === null) return null;
  const title = typeof raw.title === "string" ? raw.title.trim().slice(0, TITLE_MAX) : "";
  if (!title) return null;
  const status = isOption(STATUSES, raw.status) ? raw.status : "todo";
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : crypto.randomUUID(),
    title,
    category: isOption(CATEGORIES, raw.category) ? raw.category : "other",
    priority: isOption(PRIORITIES, raw.priority) ? raw.priority : "medium",
    status,
    dueDate: isDate(raw.dueDate) ? raw.dueDate : "",
    node: isNode(raw.node) ? raw.node : 0,
    createdAt: isDateTime(raw.createdAt) ? raw.createdAt : new Date().toISOString(),
    completedAt: status === "done" && isDateTime(raw.completedAt) ? raw.completedAt : "",
  };
}

export function sanitizeTasks(rawList) {
  const used = new Set();
  const result = [];
  for (const raw of rawList) {
    const task = normalize(raw);
    if (!task) continue;
    if (used.has(task.id)) task.id = crypto.randomUUID();
    used.add(task.id);
    result.push(task);
  }
  return result;
}

// ---- 期限 ----

// 今日の日付 "YYYY-MM-DD"（パソコンの時刻で数える。toISOString だと日本の朝9時前に前日になる）
export function getTodayString(now = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const isOverdue = (task, today) => task.status !== "done" && task.dueDate !== "" && task.dueDate < today;
export const countOverdue = (tasks, today) => tasks.filter((t) => isOverdue(t, today)).length;

export function daysBetween(from, to) {
  const utc = (s) => Date.UTC(...s.split("-").map((n, i) => (i === 1 ? n - 1 : +n)));
  return Math.round((utc(to) - utc(from)) / 86400000);
}

// ---- 絞り込み・並べ替え ----

export const DEFAULT_VIEW = {
  status: "all",
  category: "all",
  node: "all", // "all" / "0"（場面なし）/ "1"〜"10"
  keyword: "",
  hideDone: false,
  overdueOnly: false,
  sort: "created",
};

export const isViewFiltered = (v) =>
  v.status !== "all" || v.category !== "all" || v.node !== "all" || v.keyword.trim() !== "" || v.hideDone || v.overdueOnly;

export function filterTasks(tasks, view, today) {
  const keyword = view.keyword.trim().toLowerCase();
  return tasks.filter(
    (t) =>
      (view.status === "all" || t.status === view.status) &&
      (view.category === "all" || t.category === view.category) &&
      (view.node === "all" || String(t.node) === view.node) &&
      !(view.hideDone && t.status === "done") &&
      !(view.overdueOnly && !isOverdue(t, today)) &&
      (!keyword || t.title.toLowerCase().includes(keyword)),
  );
}

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

export function sortTasks(tasks, key) {
  const copy = [...tasks];
  switch (key) {
    case "created-desc":
      return copy.reverse();
    case "due": // 期限なしは最後
      return copy.sort((a, b) => (a.dueDate === b.dueDate ? 0 : !a.dueDate ? 1 : !b.dueDate ? -1 : a.dueDate < b.dueDate ? -1 : 1));
    case "priority":
      return copy.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
    default:
      return copy;
  }
}

export const applyView = (tasks, view, today) => sortTasks(filterTasks(tasks, view, today), view.sort);

// ---- 集計 ----

const tally = (list, today) => {
  const done = list.filter((t) => t.status === "done").length;
  const doing = list.filter((t) => t.status === "doing").length;
  return {
    total: list.length,
    done,
    doing,
    todo: list.length - done - doing,
    overdue: countOverdue(list, today),
    rate: list.length ? Math.round((done / list.length) * 100) : 0,
  };
};

// 全体・カテゴリー別・場面別（byNode[0] は場面なし）の集計
export function computeStats(tasks, today) {
  const byCategory = CATEGORIES.map((c) => ({ ...c, ...tally(tasks.filter((t) => t.category === c.value), today) })).filter((c) => c.total > 0);
  const byNode = Object.fromEntries([0, ...NODES.map((n) => n.id)].map((id) => [id, tally(tasks.filter((t) => t.node === id), today)]));
  return { ...tally(tasks, today), byCategory, byNode };
}
