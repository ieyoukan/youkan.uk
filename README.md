ようかんのおうち

## 開発環境

[mise](https://mise.jdx.dev/) を導入し、このディレクトリで `mise install` を実行すると、必要な Node.js と pnpm がインストールされます。

```sh
mise install
mise exec -- pnpm install
mise exec -- pnpm dev
```

PowerShell で `pnpm` を直接実行するには、`$PROFILE` に以下を追加してターミナルを開き直します。

```powershell
(&mise activate pwsh) | Out-String | Invoke-Expression
```

mise をシェルに有効化している場合は、`mise exec --` を省略できます。

## トップページの背景動画

`src/assets/hero/background.mp4` または `src/assets/hero/background.webm` に動画を置いてビルドすると、トップページに音なしのループ動画を表示できます。両方ある場合は WebM が優先されます。右下のボタンで再生と停止を切り替えられます。動画が未設定のときはグラデーションを表示します。

## トップページの「ようかんのニュース」

### 最初に一度だけ行う設定

1. [Discord Developer Portal](https://discord.com/developers/applications) でニュース専用のアプリと Bot を作る（このサイトでは作成済みの Muse を使う）。Hermes の Bot トークンは使い回さない。Bot → Privileged Gateway Intents → **Message Content Intent** を必ず有効にする。チャンネルを読めても、これが無効だと REST API では通常の投稿の本文と添付が空になる。
2. アプリの Guild Install（`bot` スコープ、サーバー全体の権限なし）で対象サーバーに招待する。Bot のロールを管理者にせず、チャンネル権限の上書きで「ようかんのニュース」（`1587529357696700437`）だけに **View Channel** と **Read Message History** を許可する。他のチャンネルは閲覧できないようにし、`@everyone` などから継承する権限も確認する。
3. Cloudflare ダッシュボードの Workers & Pages → Pages プロジェクト `youkan-uk` → Settings → Variables and Secrets で、Production に `DISCORD_BOT_TOKEN` をシークレット（Encrypt）として追加し、保存後に再デプロイする。プレビューでも Discord を使う場合だけ Preview にも追加する。値は専用 Bot のトークン単体でも、`Bot ` を先頭に付けた値でもよい。ローカルの `.env` でも両方使える。値は Git や `wrangler.jsonc` に書かない。
4. ローカルで Discord を試すなら `.env.example` を `.env` にコピーし、`DISCORD_BOT_TOKEN` に値を入れて `pnpm dev` を起動する。

### 投稿と更新

「ようかんのニュース」に投稿すると、最初の空でない行がタイトルになる。先頭の `#` などの見出し記号や強調の装飾を外し、文字だけを表示する。1行だけの投稿はタイトルだけになる。

タイトルの後は本文。Discord の Markdown で、太字・斜体・下線・取り消し線、インラインコード、コードブロック、リンク（http/https）、箇条書き・番号つきリスト、引用、見出し、改行が使える。リストは入れ子にしない。カスタム絵文字は `:名前:` と表示し、メンションは本文から除く。HTML は実行せず文字として表示する。

画像はメッセージに直接添付する。PNG・JPEG・WebP・GIF・AVIF のうち、8 MiB 以下の先頭1枚を表示する。

新しい投稿から最大2件を日本時間の日付つきで表示する。投稿者は限定しないため Bot や Webhook の通常投稿も表示される。空の投稿やシステム通知は表示しない。このチャンネルの投稿はサイトで公開されるので、投稿できる人を絞っておく。

更新は Discord のメッセージを編集し、取り下げるときは削除する。投稿一覧は Cloudflare 側で最大3分キャッシュする。トークンがない、取得に失敗した、または表示できる投稿がないときはニュース欄ごと表示しない。取得失敗と空の結果は1分キャッシュする。

添付画像は、メッセージ ID と添付 ID を使ったサイト内の URL で配信する。Cloudflare とブラウザーに最長1年間キャッシュするため、画像を差し替えるときは新しい画像を添付する。投稿を削除しても、既にキャッシュされた画像は期限やキャッシュの削除まで直接 URL で見られることがある。

Discord の応答を模したチェックは `node tests/discord-news.mjs` で実行できる（トークン不要）。
