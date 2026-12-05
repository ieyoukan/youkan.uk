/**
 * URL から og:image を取得するユーティリティ（ビルド時に使う）。
 * タイムアウト 3 秒、失敗時は undefined を返す。相対 URL は絶対 URL に直して返す。
 */
export async function fetchOgpImage(url: string, { userAgent }: { userAgent?: string } = {}): Promise<string | undefined> {
	try {
		const res = await fetch(url, {
			signal: AbortSignal.timeout(3000),
			headers: userAgent ? { "User-Agent": userAgent } : undefined,
		});
		if (!res.ok) return;
		const html = await res.text();
		const m =
			html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ??
			html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
		if (!m?.[1]) return;
		const image = new URL(m[1], res.url || url);
		if (image.protocol === "https:" || image.protocol === "http:") return image.href;
	} catch {
		return undefined;
	}
}
