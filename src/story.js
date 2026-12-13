// ストーリータブのデータ処理（画面には触らない）。章 → 場面の2階層で、本文と「変更案」を扱う。
// 本文は共有サービスに保存する。行がない項目は、data.js の初期の文章を使う。

import { NODES } from "./data.js";

export const SUMMARY_MAX = 800;
export const PENDING_MAX = 600;
export const REASON_MAX = 200;
export const AUTHOR_MAX = 12;

// 章の一覧（NODES に出てくる順）
export const CHAPTERS = [...new Set(NODES.map((n) => n.chapter))].map((name) => ({
  name,
  key: chapterKey(name),
  nodes: NODES.filter((n) => n.chapter === name),
}));

export function chapterKey(name) {
  return `chapter:${name}`;
}
export function sceneKey(id) {
  return `scene:${id}`;
}
export const conceptKey = (id) => `concept:${id}`;

// コンセプトの項目（中身は共有側に保存する。ここには題と書き方のヒントだけを置く）
export const CONCEPT_SECTIONS = [
  { id: "pitch", title: "ひとこと", hint: "このゲームを一言で言うと？（キャッチコピーのつもりで）" },
  { id: "core", title: "ゲームの核", hint: "プレイヤーに味わってほしい体験は何か。" },
  { id: "world", title: "世界観・舞台", hint: "いつ・どこで・何が起きているか。" },
  { id: "mood", title: "雰囲気と演出", hint: "ホラーの方針。怖がらせ方、音と光、あえて見せないもの。" },
  { id: "cast", title: "主人公と登場人物", hint: "誰が、何を求めて動くか。" },
  { id: "play", title: "ゲームプレイ", hint: "操作、遊びの流れ、プレイ時間の目安。" },
  { id: "visual", title: "ビジュアルとUI", hint: "ローポリの見た目、色、フォント、画面の見せ方。" },
  { id: "sound", title: "サウンド", hint: "BGM・効果音・無音の使い方。" },
  { id: "scope", title: "規模と制作の方針", hint: "章・場面の数、作らないもの、優先順位。" },
];

// 未確定事項を持つのは場面だけ（章とコンセプトはあらすじ／本文だけ）
export const hasPending = (key) => key.startsWith("scene:");

// 未確定事項は、1行に1つ。保存するときは改行でつなぐ。
export const splitLines = (text) => String(text ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
export const joinLines = (lines) => lines.join("\n");

// 初期の文章（data.js のまま）。applyStory で書き換える前に控えておく。
const DEFAULTS = new Map(NODES.map((n) => [n.id, { summary: n.summary, pending: [...n.pending] }]));

// 共有側の本文を NODES に重ねる。進捗タブの場面の詳細も、同じ文章になる。
// 行がない場面は、初期の文章に戻す。章のあらすじを { key → 本文 } で返す。
export function applyStory(rows) {
  const byKey = new Map(rows.map((r) => [r.key, r]));
  for (const node of NODES) {
    const row = byKey.get(sceneKey(node.id));
    const base = DEFAULTS.get(node.id);
    node.summary = row ? row.summary : base.summary;
    node.pending = row ? splitLines(row.pending) : [...base.pending];
  }
  return new Map(CHAPTERS.map((c) => [c.key, byKey.get(c.key)?.summary ?? ""]));
}

// 項目ごとの今の本文（key は chapter:名前 か scene:番号）
export function currentText(rows, key) {
  const row = rows.find((r) => r.key === key);
  if (!hasPending(key)) return { summary: row?.summary ?? "", pending: "", row };
  const id = Number(key.slice("scene:".length));
  const base = DEFAULTS.get(id);
  return row
    ? { summary: row.summary, pending: row.pending, row }
    : { summary: base?.summary ?? "", pending: joinLines(base?.pending ?? []), row: undefined };
}

export function isValidKey(key) {
  return CHAPTERS.some((c) => c.key === key) || NODES.some((n) => sceneKey(n.id) === key) || CONCEPT_SECTIONS.some((c) => conceptKey(c.id) === key);
}

// 入力の確認。問題があれば、画面に出す文章を返す。なければ null。
export function validateStoryInput({ summary, pending = "", reason = "" }, { needReason = false } = {}) {
  if (!String(summary).trim()) return "あらすじを入力してください。";
  if (summary.length > SUMMARY_MAX) return `あらすじは${SUMMARY_MAX}文字までです。`;
  if (pending.length > PENDING_MAX) return `未確定事項は${PENDING_MAX}文字までです。`;
  if (needReason && !reason.trim()) return "変更したい理由を一言入力してください。";
  if (reason.length > REASON_MAX) return `理由は${REASON_MAX}文字までです。`;
  return null;
}

export function newProposal(key, { summary, pending = "", reason = "" }, author, now = new Date()) {
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    key,
    author: (author || "").trim().slice(0, AUTHOR_MAX) || "名無し",
    summary: summary.trim(),
    pending: joinLines(splitLines(pending)),
    reason: reason.trim(),
    status: "open",
    decided_at: null,
    created_at: now.toISOString(),
  };
}

// 項目ごとに、検討中の案と、採用・却下された案に分ける
export function proposalsFor(proposals, key) {
  const mine = proposals.filter((p) => p.key === key);
  return {
    open: mine.filter((p) => p.status === "open"),
    decided: mine.filter((p) => p.status !== "open").sort((a, b) => String(b.decided_at ?? "").localeCompare(String(a.decided_at ?? ""))),
  };
}

export const openCount = (proposals) => proposals.filter((p) => p.status === "open").length;

// 変更案を採用したあとの本文の行
export function adoptedRow(proposal, by, now = new Date()) {
  return { key: proposal.key, summary: proposal.summary, pending: hasPending(proposal.key) ? proposal.pending : "", updated_at: now.toISOString(), updated_by: by };
}

// 保存する行（作者が直接書き換えたとき）
export function storyRow(key, { summary, pending = "" }, by, now = new Date()) {
  return { key, summary: summary.trim(), pending: hasPending(key) ? joinLines(splitLines(pending)) : "", updated_at: now.toISOString(), updated_by: by };
}

// rows に1行を入れ替え（なければ追加）
export const upsertRow = (rows, row) => [...rows.filter((r) => r.key !== row.key), row];
