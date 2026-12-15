// ストーリー・コンセプトの共有データ（本文・変更案・作者）の読み込みと、操作の受け付け。

import { adoptedRow, applyStory, newProposal, storyRow, upsertRow } from "./story.js";
import { initStory } from "./story-view.js";
import { loadAuthor, saveAuthor } from "./notes.js";
import { showToast } from "./ui.js";
import { app } from "./state.js";
import { getRoute } from "./route.js";
import { render } from "./render.js";

// ストーリーのテーブルがまだなくても、ほかの機能は動くようにする
export const pullStory = async () => {
  try {
    app.storyRows = await app.cloud.listStory();
    applyStory(app.storyRows);
    render();
  } catch (error) {
    console.warn("ストーリーを読み込めませんでした", error);
  }
};
export const pullProposals = async () => {
  try {
    app.proposals = await app.cloud.listProposals();
    render();
  } catch (error) {
    console.warn("変更案を読み込めませんでした", error);
  }
};
export const pullOwner = async () => {
  app.owner = await app.cloud.isOwner(app.session.user.email).catch(() => false);
};


const sayStoryFailed = () => {
  showToast("ストーリーを保存できませんでした。");
  pullStory();
  pullProposals();
};
const setProposalStatus = (id, status) => {
  app.proposals = app.proposals.map((p) => (p.id === id ? { ...p, status, decided_at: status === "open" ? null : new Date().toISOString() } : p));
};

// 本文を row に置き換える（row が undefined なら、その項目の行を消して初期の文章に戻す）
function putRow(key, row) {
  app.storyRows = row ? upsertRow(app.storyRows, row) : app.storyRows.filter((r) => r.key !== key);
  applyStory(app.storyRows);
  render();
  return (row ? app.cloud.saveStory(row) : app.cloud.removeStory(key)).catch(sayStoryFailed);
}

export function initStoryTab() {
  initStory({
    state: () => ({ concept: getRoute(), shared: !!app.session, rows: app.storyRows, proposals: app.proposals, owner: app.owner, designs: app.designs, userId: app.session?.user.id, author: loadAuthor() }),
    // 作者が本文を直接書き換える（直前の状態に戻せる）
    save(key, data) {
      const before = app.storyRows.find((r) => r.key === key);
      putRow(key, storyRow(key, data, loadAuthor() || "作者"));
      showToast("保存しました", { actionLabel: "元に戻す", onAction: () => putRow(key, before).then(() => showToast("元に戻しました")) });
    },
    // 仲間が変更案を出す
    propose(key, data) {
      const proposal = { ...newProposal(key, data, data.author), user_id: app.session.user.id };
      saveAuthor(proposal.author === "名無し" ? "" : proposal.author);
      app.proposals = [...app.proposals, proposal];
      render();
      const { user_id, ...row } = proposal;
      app.cloud.addProposal(row).catch(sayStoryFailed);
      showToast("変更案を出しました");
    },
    // 作者が採用する：本文に反映してから、案を「採用」にする（戻すと、本文も案も元の状態になる）
    adopt(id) {
      const proposal = app.proposals.find((p) => p.id === id);
      if (!proposal) return;
      const before = app.storyRows.find((r) => r.key === proposal.key);
      const row = adoptedRow(proposal, loadAuthor() || "作者");
      setProposalStatus(id, "adopted");
      putRow(proposal.key, row).then(() => app.cloud.decideProposal(id, "adopted")).catch(sayStoryFailed);
      showToast("本文に反映しました", {
        actionLabel: "元に戻す",
        onAction: () => {
          setProposalStatus(id, "open");
          putRow(proposal.key, before).then(() => app.cloud.decideProposal(id, "open")).then(() => showToast("元に戻しました")).catch(sayStoryFailed);
        },
      });
    },
    reject(id) {
      setProposalStatus(id, "rejected");
      render();
      app.cloud.decideProposal(id, "rejected").catch(sayStoryFailed);
      showToast("変更案を却下しました", {
        actionLabel: "元に戻す",
        onAction: () => {
          setProposalStatus(id, "open");
          render();
          app.cloud.decideProposal(id, "open").then(() => showToast("元に戻しました")).catch(sayStoryFailed);
        },
      });
    },
    withdraw(id) {
      const removed = app.proposals.find((p) => p.id === id);
      app.proposals = app.proposals.filter((p) => p.id !== id);
      render();
      app.cloud.removeProposal(id).catch(sayStoryFailed);
      if (!removed) return;
      showToast("変更案を取り下げました", {
        actionLabel: "元に戻す",
        onAction: () => {
          app.proposals = [...app.proposals, removed];
          render();
          const { user_id, ...row } = removed;
          app.cloud.addProposal(row).then(() => showToast("元に戻しました")).catch(sayStoryFailed);
        },
      });
    },
  });
}
