// charts.js
// Chart.js を使って、進捗のグラフを描くファイルです。
// 集計そのものは stats.js が行い、ここは「描く」ことだけを担当します。

import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Legend,
  LinearScale,
  Tooltip,
} from "chart.js";

// Chart.js は、使う部品だけを登録する方式（使わない部品を読み込まないので軽くなる）
Chart.register(DoughnutController, BarController, ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

let statusChart = null; // 状態の内訳（ドーナツ）
let categoryChart = null; // カテゴリー別の進み具合（横棒）

// CSS の色（変数）を読み取ります。見た目の色を style.css に1か所にまとめるためです。
function readColors() {
  const style = getComputedStyle(document.documentElement);
  const get = (name) => style.getPropertyValue(name).trim();
  return {
    text: get("--text"),
    textSub: get("--text-sub"),
    border: get("--border"),
    done: get("--done"),
    doing: get("--doing"),
    todo: get("--todo"),
  };
}

// 「動きを減らす」設定の人には、グラフのアニメーションも止める
function animationOptions() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? false : { duration: 500 };
}

// 2つのグラフを作る（最初の1回だけ）。
function createCharts(stats) {
  const colors = readColors();
  Chart.defaults.color = colors.textSub;
  Chart.defaults.font.family = '"Zen Kaku Gothic New", system-ui, sans-serif';

  statusChart = new Chart(document.querySelector("#chart-status"), {
    type: "doughnut",
    data: {
      labels: ["完了", "作業中", "未着手"],
      datasets: [
        {
          data: [stats.done, stats.doing, stats.todo],
          backgroundColor: [colors.done, colors.doing, colors.todo],
          borderColor: colors.border,
          borderWidth: 2,
        },
      ],
    },
    options: {
      maintainAspectRatio: false,
      cutout: "62%",
      animation: animationOptions(),
      plugins: { legend: { position: "bottom", labels: { color: colors.text, boxWidth: 12 } } },
    },
  });

  categoryChart = new Chart(document.querySelector("#chart-category"), {
    type: "bar",
    data: {
      labels: stats.byCategory.map((entry) => entry.label),
      datasets: [
        { label: "完了", data: stats.byCategory.map((entry) => entry.done), backgroundColor: colors.done },
        {
          label: "残り",
          data: stats.byCategory.map((entry) => entry.total - entry.done),
          backgroundColor: colors.todo,
        },
      ],
    },
    options: {
      indexAxis: "y", // 横向きの棒グラフにする
      maintainAspectRatio: false,
      animation: animationOptions(),
      scales: {
        x: { stacked: true, beginAtZero: true, ticks: { precision: 0 }, grid: { color: colors.border } },
        y: { stacked: true, grid: { display: false }, ticks: { color: colors.text } },
      },
      plugins: { legend: { position: "bottom", labels: { color: colors.text, boxWidth: 12 } } },
    },
  });
}

// グラフを最新の集計に更新します。
// 毎回作り直さず、データだけを差し替えて update() すると、なめらかに動きます。
export function renderCharts(stats) {
  const panel = document.querySelector("#chart-panel");
  const empty = document.querySelector("#chart-empty");
  const body = document.querySelector("#chart-body");

  const hasTasks = stats.total > 0;
  empty.hidden = hasTasks;
  body.hidden = !hasTasks;
  if (!hasTasks) {
    return;
  }

  // 読み上げソフト向けの説明文（グラフは画像なので、文字でも内容を伝える）
  panel.querySelector("#chart-status").setAttribute(
    "aria-label",
    `状態の内訳：完了${stats.done}件、作業中${stats.doing}件、未着手${stats.todo}件`,
  );
  panel.querySelector("#chart-category").setAttribute(
    "aria-label",
    "カテゴリー別：" + stats.byCategory.map((entry) => `${entry.label}は${entry.total}件中${entry.done}件完了`).join("、"),
  );

  try {
    if (statusChart === null) {
      createCharts(stats); // 表示された最初のときに作る（非表示だと大きさが 0 になるため）
      return;
    }
    statusChart.data.datasets[0].data = [stats.done, stats.doing, stats.todo];
    statusChart.update();

    categoryChart.data.labels = stats.byCategory.map((entry) => entry.label);
    categoryChart.data.datasets[0].data = stats.byCategory.map((entry) => entry.done);
    categoryChart.data.datasets[1].data = stats.byCategory.map((entry) => entry.total - entry.done);
    categoryChart.update();
  } catch (error) {
    // グラフが描けなくても、タスク管理そのものは使えるようにする
    console.warn("グラフを描けませんでした", error);
  }
}
