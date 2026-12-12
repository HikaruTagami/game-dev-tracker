// 進捗の内訳。ドット絵の横棒（HTML/CSS）で、状態別とカテゴリー別を描く。

const $ = (selector) => document.querySelector(selector);

// 1行＝名前・棒・件数。value は total に対する割合で棒の長さが決まる。
function bars(root, rows, label) {
  root.replaceChildren(
    ...rows.map(({ name, value, total, kind }) => {
      const row = Object.assign(document.createElement("div"), { className: "cat-row" });
      const track = Object.assign(document.createElement("span"), { className: "cat-track" });
      const fill = Object.assign(document.createElement("span"), { className: `cat-fill fill-${kind}` });
      fill.style.width = `${total ? (value / total) * 100 : 0}%`;
      track.append(fill);
      row.append(
        Object.assign(document.createElement("span"), { className: "cat-name", textContent: name }),
        track,
        Object.assign(document.createElement("span"), { className: "cat-num", textContent: `${value}/${total}` }),
      );
      return row;
    }),
  );
  root.setAttribute("aria-label", label);
}

export function renderCharts(stats) {
  const hasTasks = stats.total > 0;
  $("#chart-empty").hidden = hasTasks;
  $("#chart-body").hidden = !hasTasks;
  if (!hasTasks) return;

  const status = [
    { name: "完了", value: stats.done, kind: "done" },
    { name: "作業中", value: stats.doing, kind: "doing" },
    { name: "未着手", value: stats.todo, kind: "todo" },
  ].map((row) => ({ ...row, total: stats.total }));
  bars($("#chart-status"), status, `状態の内訳：完了${stats.done}件、作業中${stats.doing}件、未着手${stats.todo}件`);

  bars(
    $("#chart-category"),
    stats.byCategory.map((c) => ({ name: c.label, value: c.done, total: c.total, kind: "done" })),
    "カテゴリー別：" + stats.byCategory.map((c) => `${c.label}は${c.total}件中${c.done}件完了`).join("、"),
  );
}
