// main.js
// アプリの起動と、全体の組み立てを担当するファイルです。
// 「フォームが送信されたら → データを更新 → 画面を描き直す」という流れをつなぎます。

import "./style.css";
import { CATEGORIES, PRIORITIES, addTask, createTask, validateInput } from "./tasks.js";
import { fillSelect, renderTaskList, showFormError } from "./ui.js";

// アプリが持っているタスクの一覧（今はページを再読み込みすると消えます。保存は第3週で対応）
let tasks = [];

const form = document.querySelector("#task-form");
const titleInput = document.querySelector("#task-title");
const categorySelect = document.querySelector("#task-category");
const prioritySelect = document.querySelector("#task-priority");
const dueInput = document.querySelector("#task-due");

// 選択肢をセットする。優先度の初期値は「中」にしておく。
fillSelect(categorySelect, CATEGORIES);
fillSelect(prioritySelect, PRIORITIES);
prioritySelect.value = "medium";

// フォームが送信されたとき（追加ボタン or Enterキー）の処理
form.addEventListener("submit", (event) => {
  event.preventDefault(); // ページの再読み込みを止める

  const input = {
    title: titleInput.value,
    category: categorySelect.value,
    priority: prioritySelect.value,
    dueDate: dueInput.value,
  };

  const errorMessage = validateInput(input);
  if (errorMessage !== "") {
    showFormError(errorMessage);
    titleInput.focus();
    return;
  }

  showFormError("");
  tasks = addTask(tasks, createTask(input));
  renderTaskList(tasks);

  // 次の入力に備えて、タイトルと期限だけを空にする
  titleInput.value = "";
  dueInput.value = "";
  titleInput.focus();
});

// 最初の表示
renderTaskList(tasks);
