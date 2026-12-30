import { readFileSync } from "node:fs";
import { loadDiscordNews, renderDiscordMarkdown, serveDiscordNewsImage } from "../src/lib/discordNews.js";

function assert(condition, message) {
	if (!condition) throw new Error(message);
}

const origin = "https://youkan.uk";
const channelId = "1587529357696700437";
const messageId = "1587531219631870031";
const attachmentId = "1587531219631870032";
const listUrl = `https://discord.com/api/v10/channels/${channelId}/messages?limit=20`;
const messageUrl = `https://discord.com/api/v10/channels/${channelId}/messages/${messageId}`;
const imagePath = `/news-images/${messageId}/${attachmentId}`;
const cdnUrl = `https://cdn.discordapp.com/attachments/${channelId}/${attachmentId}/poster.png`;
const bytes = [137, 80, 78, 71, 13, 10, 26, 10];
const attachment = { id: attachmentId, content_type: "image/png", size: bytes.length, url: `${cdnUrl}?ex=expired` };
const message = { id: messageId, channel_id: channelId, type: 0, timestamp: "2026-12-30T05:00:00Z" };
const longLine = "あ".repeat(80);
const messages = [
	{ ...message, timestamp: "2026-12-29T15:30:00Z", content: `${longLine}\n続き` },
	{ ...message, content: "表示しない", type: 6 },
	{ ...message, content: " " },
	{ ...message, content: "古い投稿", timestamp: "2026-12-20T05:00:00Z" },
	{ ...message, type: 19, content: " \r\n\r\n## **新しい投稿**\r\n<script>文字列のまま</script>\r\n2行目", webhook_id: "789", attachments: [
		{ ...attachment, content_type: "text/html" }, attachment,
	] },
];

const requests = [];
let fetchReply = () => { throw new Error("unexpected fetch"); };
globalThis.fetch = async (url, options) => {
	requests.push({ url, options });
	return fetchReply(url);
};
const stored = new Map();
const cache = {
	async match(key) { return stored.get(key)?.clone(); },
	async put(key, value) { stored.set(key, value); },
};

assert((await loadDiscordNews(undefined, origin)).length === 0, "no token yields no news");
assert(requests.length === 0, "no token must not call Discord");
const home = readFileSync(new URL("../src/pages/index.astro", import.meta.url), "utf8");
const hero = readFileSync(new URL("../src/components/sections/HeroNews.astro", import.meta.url), "utf8");
assert(home.includes("<HeroNews server:defer />") && !home.includes('slot="fallback"'), "the static page has no fallback markup");
assert(/\{news\.length > 0 && \(\s*<section[\s\S]*<\/section>\s*\)\}\s*$/.test(hero), "an empty result renders no section");
assert(hero.includes("href={item.image}") && hero.includes("src={item.image}"), "the link and thumbnail use the same path");
assert(hero.includes("set:html={renderDiscordMarkdown(item.body)}") && hero.includes("{item.title}</h3>"), "only sanitized body HTML is inserted; title uses escaped interpolation");

fetchReply = () => Response.json(messages);
const items = await loadDiscordNews("mock-only", origin, cache);
assert(requests[0].url === listUrl, "uses the fixed news channel");
assert(requests[0].options.headers.Authorization === "Bot mock-only" && requests[0].options.redirect === "manual", "auth stays with Discord");
assert(items.length === 2 && items[0].title === "新しい投稿" && items[1].title === longLine, "the first non-empty line is the plain title, even when long");
assert(items[0].body === "<script>文字列のまま</script>\n2行目" && items[1].body === "続き", "only lines after the title become the body");
assert(renderDiscordMarkdown(items[0].body) === "<p>&lt;script&gt;文字列のまま&lt;/script&gt;<br>2行目</p>", "the cached body is escaped before HTML insertion");
assert(items[0].image === imagePath && !JSON.stringify(items).includes("discordapp.com"), "news only exposes the same-origin image path");
const [newsCache] = stored.values();
assert(newsCache.headers.get("Cache-Control") === "public, max-age=180", "successful news cache for three minutes");
assert((await loadDiscordNews("mock-only", origin, cache)).length === 2 && requests.length === 1, "cache hit avoids Discord");

fetchReply = () => Response.json([{ ...message, content: "\n### __*お知らせ*__" }]);
const [titleOnly] = await loadDiscordNews("mock-only", origin);
assert(titleOnly.title === "お知らせ" && titleOnly.body === "", "a single line has no body; nested title markers are stripped");
fetchReply = () => Response.json([{ ...message, content: "## **release_v1_rc**" }]);
assert((await loadDiscordNews("mock-only", origin))[0].title === "release_v1_rc", "plain title identifiers keep their literal underscores");

fetchReply = () => new Response(null, { status: 429 });
assert((await loadDiscordNews("mock-only", origin)).length === 0, "HTTP errors yield no news");
fetchReply = () => Response.json([{ ...message, content: " " }]);
assert((await loadDiscordNews("mock-only", origin)).length === 0, "empty payloads yield no news");
fetchReply = () => { throw new Error("simulated timeout"); };
assert((await loadDiscordNews("mock-only", origin)).length === 0, "fetch rejection yields no news");
fetchReply = () => Response.json(messages);
await loadDiscordNews("  Bot mock-only  ", origin);
assert(requests.at(-1).options.headers.Authorization === "Bot mock-only", "a prefixed token sends exactly one Bot prefix");

const freshUrl = `${cdnUrl}?ex=fresh`;
const fresh = { ...attachment, url: freshUrl };
const byId = { ...message, attachments: [fresh] };
const serve = (id = messageId, file = attachmentId, token = "Bot mock-only") =>
	serveDiscordNewsImage(token, origin, id, file, cache);
const imageResponse = (payload = bytes, type = "image/png") =>
	new Response(new Uint8Array(payload), { headers: { "Content-Type": type } });

requests.length = 0;
assert((await serve("../../other")).status === 404 && requests.length === 0, "invalid IDs never trigger an upstream request");
assert((await serve(messageId, "18446744073709551616")).status === 404 && requests.length === 0, "out-of-range snowflakes never reach Discord");
fetchReply = (url) => url === messageUrl ? Response.json(byId) : url === freshUrl ? imageResponse() : new Response(null, { status: 403 });
const image = await serve();
assert(image.status === 200 && [...new Uint8Array(await image.arrayBuffer())].join() === bytes.join(), "miss serves the downloaded image bytes");
assert(image.headers.get("Cache-Control") === "public, max-age=31536000, immutable", "browser caches immutable image IDs for a year");
assert(image.headers.get("X-Content-Type-Options") === "nosniff", "image type is not sniffed");
assert(requests.length === 2 && requests[0].url === messageUrl && requests[1].url === freshUrl, "miss obtains a fresh CDN URL from the specific message");
assert(requests[1].options.redirect === "manual" && requests[1].options.headers["User-Agent"] && !requests[1].options.headers.Authorization, "CDN download sends a User-Agent but cannot redirect or get the token");
assert(stored.has(origin + imagePath), "image bytes are cached by message and attachment IDs");
fetchReply = () => new Response(null, { status: 503 });
assert((await serve()).status === 200 && requests.length === 2, "Discord downtime cannot displace a cached image");
const cached = await serve(messageId, attachmentId, "");
assert(cached.status === 200 && [...new Uint8Array(await cached.arrayBuffer())].join() === bytes.join() && requests.length === 2, "cache hit serves bytes without Discord or a token");
stored.delete(origin + imagePath);
assert((await serve()).status === 503 && requests.length === 3, "an uncached upstream error does not poison the cache");

for (const input of [
	{ ...byId, id: attachmentId },
	{ ...byId, channel_id: attachmentId },
	{ ...byId, attachments: [{ ...fresh, id: messageId }] },
	{ ...byId, attachments: [{ ...fresh, content_type: "image/svg+xml" }] },
	{ ...byId, attachments: [{ ...fresh, size: 8 * 1024 * 1024 + 1 }] },
	{ ...byId, attachments: [{ ...fresh, url: freshUrl.replace(channelId, messageId) }] },
	{ ...byId, attachments: [{ ...fresh, url: freshUrl.replace(".com/", ".com.evil.test/") }] },
	{ ...byId, attachments: [{ ...fresh, url: freshUrl.replace("poster.png", "%2e%2e") }] },
]) {
	requests.length = 0;
	fetchReply = () => Response.json(input);
	assert((await serve()).status === 404 && requests.length === 1, "invalid message or attachment metadata never reaches the CDN");
}
for (const payload of [() => imageResponse(bytes, "text/html"), () => imageResponse([...bytes, 0])]) {
	fetchReply = (url) => url === messageUrl ? Response.json(byId) : payload();
	assert((await serve()).status === 503 && !stored.has(origin + imagePath), "rejects wrong MIME or excess response bytes without caching them");
}

const markdown = [
	"# 詳細",
	"**太字** *斜体* _斜体_ __下線__ ~~取消~~ ***強調*** __*入れ子*__",
	"次の行 `**コード** <b>`",
	"",
	"[案内](https://example.test/?a=1&b=2) と https://example.test/news.",
	"",
	"- 赤",
	"* 青",
	"2. 星",
	"3. 月",
	"> 引用",
	"> つづき",
	"```js",
	"<b> **code**",
	"  indented",
	"```",
	"<:heart:123> <a:sparkle:456> <@123> <@!123> <@&123> <#123>",
].join("\n");
const html = renderDiscordMarkdown(markdown);
for (const output of [
	"<h4>詳細</h4>",
	"<strong>太字</strong> <em>斜体</em> <em>斜体</em> <u>下線</u> <del>取消</del> <strong><em>強調</em></strong> <u><em>入れ子</em></u><br>",
	"<code>**コード** &lt;b&gt;</code>",
	'<a href="https://example.test/?a=1&amp;b=2">案内</a> と <a href="https://example.test/news">https://example.test/news</a>.',
	"<ul><li>赤</li><li>青</li></ul>",
	'<ol start="2"><li>星</li><li>月</li></ol>',
	"<blockquote><p>引用<br>つづき</p></blockquote>",
	"<pre><code>&lt;b&gt; **code**\n  indented</code></pre>",
	":heart: :sparkle:",
]) assert(html.includes(output), `renders ${output}`);
assert(!html.includes("<@") && !html.includes("<#") && !html.includes("&lt;@"), "Discord mentions are dropped rather than turned into tags");
assert(renderDiscordMarkdown("\n \t") === "", "blank Markdown produces no markup");

const untrusted = renderDiscordMarkdown([
	'<script>alert(1)</script> <img src=x onerror="alert(1)">',
	"[bad](javascript:alert(1)) [entity](javascript&#58;alert(1)) [relative](//example.test/)",
	'[quotes](https://example.test/" onerror="alert(1)) [<img onerror=alert(1)>](http://example.test/)',
	"[amp](https://example.test/?x=&quot;onerror=1) &lt;script&gt;",
].join("\n"));
assert(untrusted.includes("&lt;script&gt;") && untrusted.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"), "raw HTML and event attributes remain text");
assert(!untrusted.includes("<script") && !untrusted.includes("<img") && !untrusted.includes('href="javascript:') && !untrusted.includes('href="//'), "raw tags and unsafe schemes are never emitted");
assert(!untrusted.includes('" onerror="') && !untrusted.includes('href="https://example.test/&quot;'), "quoted link targets cannot break out of href");
assert(untrusted.includes('<a href="http://example.test/">&lt;img onerror=alert(1)&gt;</a>') && untrusted.includes('href="https://example.test/?x=&amp;quot;onerror=1"'), "safe targets keep escaped labels and cannot smuggle entities");
console.log("Discord hero news, image and Markdown checks passed");
