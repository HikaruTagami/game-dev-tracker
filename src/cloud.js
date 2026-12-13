// チームで共有するための Supabase との接続。ログイン・タスク・書置き・デザイン案を扱う。
// .env.local に VITE_SUPABASE_URL と VITE_SUPABASE_KEY がなければ使われず、アプリはこの端末だけで動く。

const env = import.meta.env ?? {};
export const cloudConfigured = Boolean(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_KEY);

const BUCKET = "designs";

const toTaskRow = (t) => ({
  id: t.id, title: t.title, category: t.category, priority: t.priority, status: t.status,
  due_date: t.dueDate, node: t.node, created_at: t.createdAt, completed_at: t.completedAt,
});
const fromTaskRow = (r) => ({
  id: r.id, title: r.title, category: r.category, priority: r.priority, status: r.status,
  dueDate: r.due_date ?? "", node: r.node ?? 0, createdAt: r.created_at, completedAt: r.completed_at ?? "",
});

const check = ({ data, error }) => {
  if (error) throw error;
  return data;
};

export async function connectCloud() {
  const { createClient } = await import("@supabase/supabase-js");
  const client = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_KEY, { auth: { flowType: "pkce" } });

  // 変更を1つずつ順番に送る（連続して操作しても順序が入れ替わらないように）
  let queue = Promise.resolve();
  let waiting = 0;
  const enqueue = (job) => {
    waiting++;
    const run = queue.then(job);
    queue = run.catch(() => {}).finally(() => waiting--);
    return run;
  };

  return {
    // ---- ログイン ----
    async getSession() {
      return check(await client.auth.getSession()).session;
    },
    onSession(callback) {
      client.auth.onAuthStateChange((_event, session) => callback(session));
    },
    async sendLoginLink(email) {
      const { error } = await client.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname },
      });
      if (error) throw error;
    },
    // メールに書かれたコードで入る（リンクを開き直さずに済む）
    async verifyLoginCode(email, code) {
      const { error } = await client.auth.verifyOtp({ email, token: code, type: "email" });
      if (error) throw error;
    },
    signOut: () => client.auth.signOut(),

    // ---- タスク ----
    async listTasks() {
      await queue;
      return check(await client.from("tasks").select("*").order("created_at", { ascending: true })).map(fromTaskRow);
    },
    // prev → next の差分だけを送る（変わったタスクを upsert、消えたタスクを delete）
    syncTasks(prev, next) {
      const before = new Map(prev.map((t) => [t.id, JSON.stringify(t)]));
      const changed = next.filter((t) => before.get(t.id) !== JSON.stringify(t));
      const kept = new Set(next.map((t) => t.id));
      const removed = prev.filter((t) => !kept.has(t.id)).map((t) => t.id);
      return enqueue(async () => {
        if (changed.length) check(await client.from("tasks").upsert(changed.map(toTaskRow)));
        if (removed.length) check(await client.from("tasks").delete().in("id", removed));
      });
    },

    // ---- 書置き ----
    async listNotes() {
      await queue;
      // 新しい100件と、ピン止め（古くても残す）を合わせる
      const [recent, pins] = await Promise.all([
        client.from("notes").select("*").order("at", { ascending: false }).limit(100),
        client.from("notes").select("*").like("id", "pin~%"),
      ]);
      const byId = new Map([...check(recent), ...check(pins)].map((n) => [n.id, n]));
      return [...byId.values()].sort((a, b) => a.at.localeCompare(b.at)).map((n) => ({ id: n.id, author: n.author, text: n.text, at: n.at, userId: n.user_id }));
    },
    addNote: ({ id, author, text, at }) => enqueue(async () => check(await client.from("notes").insert({ id, author, text, at }))),
    removeNote: (id) => enqueue(async () => check(await client.from("notes").delete().eq("id", id))),

    // ---- ストーリー ----
    // 作者（本文を直接書き換えられる人）かどうか。owners に自分のメールがあれば作者。
    async isOwner(email) {
      const rows = check(await client.from("owners").select("email"));
      return rows.some((r) => r.email.toLowerCase() === String(email).toLowerCase());
    },
    async listStory() {
      await queue;
      return check(await client.from("story").select("*"));
    },
    saveStory: (row) => enqueue(async () => check(await client.from("story").upsert({ ...row, updated_at: new Date().toISOString() }))),
    removeStory: (key) => enqueue(async () => check(await client.from("story").delete().eq("key", key))),
    async listProposals() {
      await queue;
      return check(await client.from("story_proposals").select("*").order("created_at", { ascending: true }));
    },
    addProposal: (p) => enqueue(async () => check(await client.from("story_proposals").insert(p))),
    decideProposal: (id, status) => enqueue(async () => check(await client.from("story_proposals").update({ status, decided_at: status === "open" ? null : new Date().toISOString() }).eq("id", id))),
    removeProposal: (id) => enqueue(async () => check(await client.from("story_proposals").delete().eq("id", id))),

    // ---- 資料（ゲームの詳しい説明。作者が登録し、ログインした人が開く） ----
    async getGuideUrl() {
      const files = check(await client.storage.from(BUCKET).list("guide"));
      const file = files.find((f) => f.name && !f.name.startsWith("."));
      if (!file) return null;
      const ext = file.name.includes(".") ? file.name.slice(file.name.lastIndexOf(".")) : "";
      const { data, error } = await client.storage.from(BUCKET).createSignedUrl(`guide/${file.name}`, 600, { download: `ゲームの資料${ext}` });
      if (error) throw error;
      return data.signedUrl;
    },
    setGuide: (file) =>
      enqueue(async () => {
        const old = check(await client.storage.from(BUCKET).list("guide")).filter((f) => f.name && !f.name.startsWith("."));
        if (old.length) check(await client.storage.from(BUCKET).remove(old.map((f) => `guide/${f.name}`)));
        const ext = file.name.toLowerCase().endsWith(".pdf") ? ".pdf" : ".docx";
        check(await client.storage.from(BUCKET).upload(`guide/guide${ext}`, file, { contentType: file.type || "application/octet-stream" }));
      }),

    // ---- デザイン案 ----
    async listDesigns() {
      await queue;
      const rows = check(await client.from("designs").select("*").order("at", { ascending: true }));
      if (!rows.length) return [];
      const signed = check(await client.storage.from(BUCKET).createSignedUrls(rows.map((r) => r.path), 3600));
      const urls = new Map(signed.map((s) => [s.path, s.signedUrl]));
      return rows.filter((r) => urls.get(r.path)).map((r) => ({ id: r.id, caption: r.caption, author: r.author, at: r.at, url: urls.get(r.path) }));
    },
    addDesign: ({ id, caption, author, at, blob }) =>
      enqueue(async () => {
        check(await client.storage.from(BUCKET).upload(id, blob, { contentType: blob.type || "image/png" }));
        const { error } = await client.from("designs").insert({ id, caption, author, at, path: id, type: blob.type || "image/png" });
        if (error) {
          await client.storage.from(BUCKET).remove([id]);
          throw error;
        }
      }),
    removeDesign: (id) =>
      enqueue(async () => {
        check(await client.storage.from(BUCKET).remove([id]));
        check(await client.from("designs").delete().eq("id", id));
      }),

    // ---- 変更の通知（ほかの人の操作を反映する） ----
    // table は "tasks" | "notes" | "designs"。通知が来なくても、定期的に確認する側で補う。
    subscribe(onChange) {
      const channel = client.channel("game-dev-tracker");
      for (const table of ["tasks", "notes", "designs", "story", "story_proposals"]) channel.on("postgres_changes", { event: "*", schema: "public", table }, () => onChange(table));
      channel.subscribe();
      return () => client.removeChannel(channel);
    },
    isBusy: () => waiting > 0,
    whenIdle: () => queue,
  };
}
