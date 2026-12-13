-- ストーリータブ用のテーブルと権限。Supabase の「SQL Editor」に貼り付けて、1回だけ実行します。
-- 本文の編集と、変更案の「採用・却下」ができるのは「作者」（owners に登録したメールアドレス）だけです。
-- ほかの仲間は、読むことと、変更案を出すことができます。

-- 作者の一覧。下の最後の insert で、自分のメールアドレスを登録します。
create table if not exists owners (
  email text primary key
);

-- 章と場面の本文。key は 'chapter:序章' や 'scene:3' の形。行がない項目は、アプリ内の初期の文章が表示されます。
create table if not exists story (
  key text primary key,
  summary text not null default '',
  pending text not null default '',
  updated_at timestamptz not null default now(),
  updated_by text not null default ''
);

-- 変更案。採用すると、summary と pending が本文に反映されます。
create table if not exists story_proposals (
  id text primary key,
  key text not null,
  author text not null default '',
  summary text not null default '',
  pending text not null default '',
  reason text not null default '',
  status text not null default 'open' check (status in ('open', 'adopted', 'rejected')),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid()
);

grant usage on schema public to authenticated;
grant select on owners to authenticated;
grant select, insert, update, delete on story, story_proposals to authenticated;

alter table owners enable row level security;
alter table story enable row level security;
alter table story_proposals enable row level security;

drop policy if exists "members read" on owners;
drop policy if exists "members read" on story;
drop policy if exists "owner write" on story;
drop policy if exists "members read" on story_proposals;
drop policy if exists "members propose" on story_proposals;
drop policy if exists "owner decide" on story_proposals;
drop policy if exists "owner or author delete" on story_proposals;

create policy "members read" on owners for select to authenticated using (true);

create policy "members read" on story for select to authenticated using (true);
create policy "owner write" on story for all to authenticated
  using (exists (select 1 from owners where lower(email) = lower(auth.jwt() ->> 'email')))
  with check (exists (select 1 from owners where lower(email) = lower(auth.jwt() ->> 'email')));

create policy "members read" on story_proposals for select to authenticated using (true);
create policy "members propose" on story_proposals for insert to authenticated with check (status = 'open');
create policy "owner decide" on story_proposals for update to authenticated
  using (exists (select 1 from owners where lower(email) = lower(auth.jwt() ->> 'email')))
  with check (exists (select 1 from owners where lower(email) = lower(auth.jwt() ->> 'email')));
create policy "owner or author delete" on story_proposals for delete to authenticated
  using (user_id = auth.uid() or exists (select 1 from owners where lower(email) = lower(auth.jwt() ->> 'email')));

-- 変更をすぐ画面に反映する
do $$
begin
  alter publication supabase_realtime add table story;
  alter publication supabase_realtime add table story_proposals;
exception when duplicate_object then null;
end $$;

-- ★ 自分のメールアドレスに書き換えてから実行してください（ログインに使っているアドレス）
insert into owners (email) values ('ここに自分のメールアドレス') on conflict do nothing;
