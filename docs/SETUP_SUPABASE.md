# チームで共有するための設定（Supabase）

タスク・書置き・デザイン案を、ログインした仲間だけで共有するための設定です。
**最初に1回だけ**行えば、あとは `npm run dev` で普段どおり使えます。設定しなければ、これまでどおり自分のPCだけで動きます。

## 1. ライブラリを入れる

```
npm install @supabase/supabase-js
```

## 2. Supabase のプロジェクトを作る

1. https://supabase.com でアカウントを作り（GitHubでログインできます）、「New project」を押す。
2. 名前は `game-dev-tracker` など。データベースのパスワードを決める（控えておく）。地域は `Northeast Asia (Tokyo)` が近い。プランは Free。
3. 作成が終わるまで数分待つ。

## 3. テーブルを作る

左のメニュー **SQL Editor** → 「New query」に、`supabase/schema.sql` の中身をすべて貼り付けて **Run**。
「Success」と出れば完了です（タスク・書置き・デザイン案の入れ物と、ログインした人だけが使える権限ができます）。

## 4. 新規登録を止めて、仲間を招待する（大事）

誰でも登録できる状態だと、知らない人が入れてしまいます。

1. **Authentication → Sign In / Providers**（または Settings）を開き、「Allow new users to sign up」を **OFF** にして保存。
2. **Authentication → Users → Invite user** に、仲間（と自分）のメールアドレスを入れて招待する。
3. **Authentication → URL Configuration** の **Redirect URLs** に、次を追加する。
   - `http://localhost:5173/**`
   - 公開したあとは、公開先のURL（例：`https://自分のアプリ.vercel.app/**`）も追加する。

## 5. アプリに接続情報を書く

1. Supabase の **Project Settings → API**（または Connect）で、次の2つを見つける。
   - **Project URL**（`https://〜.supabase.co`）
   - **Publishable key**（`sb_publishable_〜`。古い表示では `anon public` キー）
   - ※ `service_role` / secret キーは、絶対に使わない・書かない。
2. プロジェクトの直下に `.env.local` という名前のファイルを作り、`.env.example` を参考に2行書く。
3. `npm run dev` を止めて、もう一度起動する（`.env.local` は起動時に読み込まれる）。

## 6. 使い方

- 画面右上の「ログイン」→ 招待されたメールを入力 →「リンクを送る」。届いたメールのリンクを **同じブラウザで** 開くとログインできる。
- ログインすると「共有中：メールアドレス」と出て、タスク・書置き・デザイン案が全員で共有される。
- それまでこのPCで作っていたタスクは、タスクタブの「この端末のタスクをチームに取り込む」で共有側に移せる。
- ログアウトすると、この端末だけのデータに戻る（共有側のデータは消えない）。

## 注意

- 無料プランは、**1週間ほど誰も使わないとプロジェクトが一時停止**される。Supabase のダッシュボードから「Restore」で戻せる。
- 無料プランの上限：データベース 500MB・画像 1GB。デザイン案は長辺1600pxに縮めて保存している。
- ログインメールは、無料の標準設定だと送れる数が少ない（1時間に数通）。届かないときは少し待つ。
- Publishable key はブラウザに公開される前提の鍵で、データはログインした人にしか見せない設定（schema.sql の権限）で守っている。**権限の設定（手順3）と新規登録OFF（手順4）が守りの本体**なので、必ず行う。
