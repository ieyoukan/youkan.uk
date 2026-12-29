import { getSecret } from "astro:env/server";
import type { APIRoute } from "astro";
import { serveDiscordNewsImage } from "../../../lib/discordNews.js";

export const prerender = false;

export const GET: APIRoute = ({ locals, params, url }) => {
	const { runtime } = locals as { runtime?: { caches: { default: Cache } } };
	return serveDiscordNewsImage(
		getSecret("DISCORD_BOT_TOKEN"), url.origin, params.messageId, params.attachmentId, runtime?.caches.default,
	);
};
