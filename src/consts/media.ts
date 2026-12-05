type BackgroundVideoSource = { src: string; type: "video/webm" | "video/mp4" };

const videoAssets = import.meta.glob<string>(["../assets/hero/background.webm", "../assets/hero/background.mp4"], {
	eager: true,
	import: "default",
	query: "?url",
});

// 両方ある場合は WebM を先に並べ、対応する形式をブラウザに選ばせる。
export const backgroundVideos: BackgroundVideoSource[] = [];
for (const format of ["webm", "mp4"] as const) {
	const src = videoAssets[`../assets/hero/background.${format}`];
	if (src) backgroundVideos.push({ src, type: `video/${format}` });
}

export const sampleVoiceSrc: string | null = null;
