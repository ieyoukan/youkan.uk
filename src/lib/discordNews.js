const channelId = "1587529357696700437";
const messagesUrl = `https://discord.com/api/v10/channels/${channelId}/messages`;
const maxImageBytes = 8 * 1024 * 1024;
const imageType = /^image\/(?:png|jpeg|webp|gif|avif)$/;

/** @param {string} line */
function plainTitle(line) {
	let title = line.trim().replace(/^#{1,6}(?:\s+|$)/, "");
	const marks = /(\*{1,3}|~~)(\S.*?\S|\S)\1|(?<![\p{L}\p{N}])(_{1,3})(\S.*?\S|\S)\3(?![\p{L}\p{N}])/gu;
	for (;;) {
		const next = title.replace(marks, "$2$4");
		if (next === title) return title.trim();
		title = next;
	}
}

/** @type {Record<string, string>} */
const htmlEntities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const inlineTokens = new RegExp([
	/\\(?<escaped>[\\`*_~<>[\]])/,
	/(?<ticks>`{1,3})(?<code>[^`]+)\k<ticks>/,
	/!?\[(?<label>[^[\]]+)\]\((?<target>(?:[^()]|\([^()]*\))*)\)/,
	/<a?:(?<emoji>[a-z0-9_]+):\d+>|<(?<mention>@!?|@&|#)\d+>|<[^>]*>/,
	/(?<url>https?:\/\/[^\s<>"'`\\]+)/,
	/(?<mark>\*{1,3}|_{1,3}|~~)(?<span>(?=\S).+?)(?<=\S)\k<mark>(?![*_~])/,
].map((pattern) => pattern.source).join("|"), "gi");
const webUrl = /^https?:\/\/[^/?#\s<>"'`\\]+[^\s<>"'`\\]*$/i;
const listItem = /^ {0,3}(?:[-+*]|(\d{1,9})[.)])[ \t]+(.*)$/;
const quoteLine = /^ {0,3}>(?:[ \t]+|(?=>|$))(.*)$/;

/** @param {string} value */
function isWebUrl(value) {
	return webUrl.test(value) && !/\p{Cc}/u.test(value);
}

/** @param {string} value */
function escapeHtml(value) {
	return value.replace(/[&<>"']/g, (char) => htmlEntities[char]);
}

/** @param {string} text @param {boolean} [links] @param {number} [depth] @returns {string} */
function renderInline(text, links = true, depth = 0) {
	if (depth >= 6) return escapeHtml(text);
	let html = "";
	let end = 0;
	// Escape every literal before emission; generated tags are never parsed as Markdown.
	for (const token of text.matchAll(inlineTokens)) {
		const { escaped, code, label, target, emoji, mention, url, mark, span } = token.groups ?? {};
		html += escapeHtml(text.slice(end, token.index));
		end = token.index + token[0].length;
		if (escaped) html += escapeHtml(escaped);
		else if (code) html += `<code>${escapeHtml(code)}</code>`;
		else if (emoji) html += `:${escapeHtml(emoji)}:`;
		else if (mention) continue;
		else if (links && target && !token[0].startsWith("!") && isWebUrl(target)) {
			html += `<a href="${escapeHtml(target)}">${renderInline(label, false, depth + 1)}</a>`;
		} else if (links && url) {
			const href = url.replace(/[.,!?;:]+$/, "");
			html += isWebUrl(href)
				? `<a href="${escapeHtml(href)}">${escapeHtml(href)}</a>${escapeHtml(url.slice(href.length))}`
				: escapeHtml(url);
		} else if (mark && span) {
			const inside = renderInline(span, links, depth + 1);
			if (mark === "***") html += `<strong><em>${inside}</em></strong>`;
			else {
				const tag = mark === "**" ? "strong" : mark === "__" || mark === "___" ? "u" : mark === "~~" ? "del" : "em";
				html += `<${tag}>${inside}</${tag}>`;
			}
		} else html += escapeHtml(token[0]);
	}
	return html + escapeHtml(text.slice(end));
}

/** @param {string} body @param {number} [depth] @returns {string} */
export function renderDiscordMarkdown(body, depth = 0) {
	// shortcut: news uses a small Discord Markdown subset, not full CommonMark (lists are flat).
	const lines = body.split(/\r\n?|\n/);
	const blocks = [];
	/** @type {string[]} */
	let paragraph = [];
	const flush = () => {
		if (paragraph.length) blocks.push(`<p>${paragraph.map((line) => renderInline(line)).join("<br>")}</p>`);
		paragraph = [];
	};
	let i = 0;
	while (i < lines.length) {
		const line = lines[i++];
		const fence = /^ {0,3}(`{3,})[^`]*$/.exec(line);
		const heading = /^ {0,3}(#{1,6})[ \t]+(.+)$/.exec(line);
		const quote = depth < 4 ? quoteLine.exec(line) : null;
		let list = listItem.exec(line);
		if (fence) {
			flush();
			const code = [];
			while (i < lines.length) {
				const codeLine = lines[i++];
				const close = /^ {0,3}(`{3,})\s*$/.exec(codeLine);
				if (close && close[1].length >= fence[1].length) break;
				code.push(codeLine);
			}
			blocks.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
		} else if (heading) {
			flush();
			const level = Math.min(heading[1].length + 3, 6); // Keep headings below the news item title.
			blocks.push(`<h${level}>${renderInline(heading[2])}</h${level}>`);
		} else if (quote) {
			flush();
			const quoted = [quote[1]];
			let next = quoteLine.exec(lines[i] ?? "");
			while (next) {
				quoted.push(next[1]);
				next = quoteLine.exec(lines[++i] ?? "");
			}
			blocks.push(`<blockquote>${renderDiscordMarkdown(quoted.join("\n"), depth + 1)}</blockquote>`);
		} else if (list) {
			flush();
			const ordered = Boolean(list[1]);
			const tag = ordered ? "ol" : "ul";
			const opening = ordered && Number(list[1]) !== 1 ? `<ol start="${Number(list[1])}">` : `<${tag}>`;
			const entries = [];
			while (list && Boolean(list[1]) === ordered) {
				entries.push(`<li>${renderInline(list[2])}</li>`);
				list = listItem.exec(lines[i] ?? "");
				if (list && Boolean(list[1]) === ordered) i++;
			}
			blocks.push(`${opening}${entries.join("")}</${tag}>`);
		} else if (line.trim()) paragraph.push(line);
		else flush();
	}
	flush();
	return blocks.join("");
}

/** @param {unknown} value */
function isSnowflake(value) {
	return typeof value === "string" && /^[1-9][0-9]{16,19}$/.test(value) && BigInt(value) <= 18446744073709551615n;
}

/** @param {unknown} token */
function normalizeToken(token) {
	return typeof token === "string" ? token.trimStart().replace(/^Bot\s+/i, "").trim() : "";
}

/** @param {unknown} messageId @param {unknown} attachmentId */
function imagePath(messageId, attachmentId) {
	return `/news-images/${messageId}/${attachmentId}`;
}

/** @param {{ id?: unknown, size?: number, content_type?: string }} [file] */
function isImageAttachment(file) {
	return Boolean(file && isSnowflake(file.id) && imageType.test(file.content_type ?? "") &&
		typeof file.size === "number" && Number.isInteger(file.size) && file.size > 0 && file.size <= maxImageBytes);
}

/** @param {string} url @param {string} botToken @param {AbortSignal} signal */
function fetchDiscord(url, botToken, signal) {
	return fetch(url, { headers: { Authorization: `Bot ${botToken}`, "User-Agent": "DiscordBot (https://youkan.uk, 1.0)" }, redirect: "manual", signal });
}

/** @typedef {{ date: string, title: string, body: string, image?: string }} DiscordNewsItem */

/**
 * @param {unknown} token
 * @param {string} origin
 * @param {Pick<Cache, "match" | "put">} [cache]
 * @returns {Promise<DiscordNewsItem[]>}
 */
export async function loadDiscordNews(token, origin, cache) {
	const botToken = normalizeToken(token);
	if (!botToken) return [];

	// The cache key is shared across island URLs, whose encrypted query strings can vary by build.
	const key = `${origin}/_server-islands/hero-news-cache-v3`;
	try {
		const hit = await cache?.match(key);
		if (hit) return await hit.json();
	} catch {
		// A cache miss or failure must not make the news unavailable.
	}

	/** @type {DiscordNewsItem[]} */
	let items = [];
	try {
		const response = await fetchDiscord(`${messagesUrl}?limit=20`, botToken, AbortSignal.timeout(5000));
		const messages = response.ok ? await response.json() : null;
		if (Array.isArray(messages)) {
			for (const message of messages) {
				// Default messages and replies only; author and webhook are not filters.
				if (message?.type !== 0 && message?.type !== 19) continue;
				if (typeof message.content !== "string" || !message.content.trim()) continue;
				if (typeof message.timestamp !== "string" || !Number.isFinite(Date.parse(message.timestamp))) continue;

				const [firstLine, ...lines] = message.content.trimStart().split(/\r\n?|\n/);
				const title = plainTitle(firstLine);
				const attachment = message.channel_id === channelId && isSnowflake(message.id) && Array.isArray(message.attachments)
					? message.attachments.find(isImageAttachment) : undefined;
				items.push({
					date: new Date(message.timestamp).toISOString(),
					title,
					body: lines.join("\n"),
					image: attachment ? imagePath(message.id, attachment.id) : undefined,
				});
			}
			items = items.sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 2);
		}
	} catch {
		// Do not log Discord errors or request details. No news renders on failure.
	}

	try {
		await cache?.put(key, Response.json(items, {
			headers: { "Cache-Control": `public, max-age=${items.length ? 180 : 60}` },
		}));
	} catch {
		// Cache writes are best-effort.
	}
	return items;
}

/**
 * @param {unknown} token
 * @param {string} origin
 * @param {string | undefined} messageId
 * @param {string | undefined} attachmentId
 * @param {Pick<Cache, "match" | "put">} [cache]
 */
export async function serveDiscordNewsImage(token, origin, messageId, attachmentId, cache) {
	const unavailable = (/** @type {number} */ status, /** @type {string} */ upstream = "") => new Response(null, {
		status, headers: { "Cache-Control": "no-store", "X-News-Upstream": upstream },
	});
	if (!isSnowflake(messageId) || !isSnowflake(attachmentId)) return unavailable(404);
	const key = origin + imagePath(messageId, attachmentId);
	try {
		const hit = await cache?.match(key);
		if (hit?.ok) return hit;
	} catch {
		// Cache access is best-effort.
	}
	const botToken = normalizeToken(token);
	if (!botToken) return unavailable(404);

	try {
		const signal = AbortSignal.timeout(15000);
		const reply = await fetchDiscord(`${messagesUrl}/${messageId}`, botToken, signal);
		if (!reply.ok) return unavailable(reply.status === 404 ? 404 : 503, `discord-${reply.status}`);
		const message = await reply.json();
		if (message?.id !== messageId || message?.channel_id !== channelId || !Array.isArray(message.attachments)) return unavailable(404);
		const file = message.attachments.find((attachment) => attachment?.id === attachmentId);
		if (!isImageAttachment(file) || typeof file.url !== "string") return unavailable(404);

		// Only the API-selected attachment's exact CDN path is accepted; never follow redirects.
		const cdn = /^https:\/\/(?:cdn\.discordapp\.com|media\.discordapp\.net)(\/attachments\/\d+\/\d+\/)([^\s/?#\\]+)(?:\?[^#\s\\]*)?$/.exec(file.url);
		if (cdn?.[1] !== `/attachments/${channelId}/${attachmentId}/` || /^(?:\.|%2e){1,2}$|%2f|%5c/i.test(cdn[2])) return unavailable(404);
		const image = await fetch(file.url, { headers: { "User-Agent": "DiscordBot (https://youkan.uk, 1.0)" }, redirect: "manual", signal });
		const type = image.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
		if (!image.ok || type !== file.content_type || !image.body) {
			void image.body?.cancel().catch(() => {});
			return unavailable(503, `cdn-${image.status}-${type ?? "none"}`);
		}

		// Bound actual bytes even if the CDN omits Content-Length or reports the wrong size.
		const reader = image.body.getReader();
		const bytes = new Uint8Array(file.size);
		let size = 0;
		for (;;) {
			const chunk = await reader.read();
			if (chunk.done) break;
			if (size + chunk.value.length > bytes.length) {
				void reader.cancel().catch(() => {});
				return unavailable(503, "cdn-oversize");
			}
			bytes.set(chunk.value, size);
			size += chunk.value.length;
		}
		if (size !== bytes.length) return unavailable(503, `cdn-size-${size}`);

		const response = new Response(bytes, { headers: {
			"Cache-Control": "public, max-age=31536000, immutable",
			"Content-Type": file.content_type,
			"Content-Length": String(size),
			"X-Content-Type-Options": "nosniff",
			"Content-Security-Policy": "script-src 'none'; sandbox",
		} });
		try {
			await cache?.put(key, response.clone());
		} catch {
			// The image is still usable if the edge cache cannot store it.
		}
		return response;
	} catch (error) {
		return unavailable(503, `error-${error instanceof Error ? `${error.name}-${error.message}`.replace(/[^a-zA-Z0-9]+/g, "-").slice(0, 80) : "unknown"}`);
	}
}
