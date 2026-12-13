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
  if (key.startsWith("chapter:")) return { summary: row?.summary ?? "", pending: "", row };
  const id = Number(key.slice("scene:".length));
  const base = DEFAULTS.get(id);
  return row
    ? { summary: row.summary, pending: row.pending, row }
    : { summary: base?.summary ?? "", pending: joinLines(base?.pending ?? []), row: undefined };
}

export function isValidKey(key) {
  return CHAPTERS.some((c) => c.key === key) || NODES.some((n) => sceneKey(n.id) === key);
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
  return { key: proposal.key, summary: proposal.summary, pending: proposal.key.startsWith("chapter:") ? "" : proposal.pending, updated_at: now.toISOString(), updated_by: by };
}

// 保存する行（作者が直接書き換えたとき）
export function storyRow(key, { summary, pending = "" }, by, now = new Date()) {
  return { key, summary: summary.trim(), pending: key.startsWith("chapter:") ? "" : joinLines(splitLines(pending)), updated_at: now.toISOString(), updated_by: by };
}

// rows に1行を入れ替え（なければ追加）
export const upsertRow = (rows, row) => [...rows.filter((r) => r.key !== row.key), row];
