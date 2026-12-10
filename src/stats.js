// stats.js
// タスクの集計だけを行うファイルです（画面にも localStorage にも触れません）。
// グラフや進捗ゲージに渡す数字は、ここで作ります。

import { CATEGORIES, countOverdue } from "./tasks.js";

// タスクの配列から、集計結果を作ります。
// 戻り値の例：
//   { total: 5, done: 2, doing: 1, todo: 2, overdue: 1, rate: 40,
//     byCategory: [{ value: "design", label: "デザイン", total: 2, done: 1 }, ...] }
export function computeStats(tasks, today) {
  const total = tasks.length;
  const done = tasks.filter((task) => task.status === "done").length;
  const doing = tasks.filter((task) => task.status === "doing").length;
  const todo = total - done - doing;

  // 進捗率（%）。タスクが0件のときは 0 にして、0で割る計算を避ける
  const rate = total === 0 ? 0 : Math.round((done / total) * 100);

  // カテゴリーごとの件数。タスクがないカテゴリーはグラフに出さない
  const byCategory = CATEGORIES.map((category) => {
    const inCategory = tasks.filter((task) => task.category === category.value);
    return {
      value: category.value,
      label: category.label,
      total: inCategory.length,
      done: inCategory.filter((task) => task.status === "done").length,
    };
  }).filter((entry) => entry.total > 0);

  return { total, done, doing, todo, overdue: countOverdue(tasks, today), rate, byCategory };
}
