-- Game Dev Tracker 用のテーブルと権限。Supabase の「SQL Editor」に貼り付けて、1回だけ実行します。
-- ログインした人（招待された仲間）だけが読み書きできます。

create table if not exists tasks (
  id text primary key,
  title text not null,
  category text not null,
  priority text not null,
  status text not null,
  due_date text not null default '',
  node int not null default 0,
  created_at text not null,
  completed_at text not null default ''
);

create table if not exists notes (
  id text primary key,
  author text not null,
  text text not null,
  at timestamptz not null default now(),
  user_id uuid default auth.uid()
);

create table if not exists designs (
  id text primary key,
  caption text not null default '',
  author text not null,
  at timestamptz not null default now(),
  path text not null,
  type text not null,
  user_id uuid default auth.uid()
);

-- ログインした人が、これらのテーブルをAPI経由で使えるようにする
-- （プロジェクト作成時に「新しいテーブルへのAPIアクセスを自動的に許可する」をOFFにした場合は、この行が必要）
grant usage on schema public to authenticated;
grant select, insert, update, delete on tasks, notes, designs to authenticated;

alter table tasks enable row level security;
alter table notes enable row level security;
alter table designs enable row level security;

drop policy if exists "members all" on tasks;
drop policy if exists "members all" on notes;
drop policy if exists "members all" on designs;
create policy "members all" on tasks for all to authenticated using (true) with check (true);
create policy "members all" on notes for all to authenticated using (true) with check (true);
create policy "members all" on designs for all to authenticated using (true) with check (true);

-- 画像の置き場（非公開）
insert into storage.buckets (id, name, public) values ('designs', 'designs', false) on conflict (id) do nothing;

drop policy if exists "members read designs" on storage.objects;
drop policy if exists "members add designs" on storage.objects;
drop policy if exists "members delete designs" on storage.objects;
create policy "members read designs" on storage.objects for select to authenticated using (bucket_id = 'designs');
create policy "members add designs" on storage.objects for insert to authenticated with check (bucket_id = 'designs');
create policy "members delete designs" on storage.objects for delete to authenticated using (bucket_id = 'designs');

-- ほかの人の変更を、すぐ画面に反映する（なくても、数十秒ごとの確認で反映される）
do $$
begin
  alter publication supabase_realtime add table tasks;
  alter publication supabase_realtime add table notes;
  alter publication supabase_realtime add table designs;
exception when duplicate_object then null;
end $$;
