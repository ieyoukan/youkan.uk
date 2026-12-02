/**
 * セクション境目のフリルを SVG で作る。静止画と操作に反応する波の両方で同じ形を使う。
 *
 * 一列のフリルを描く。帯そのものを大きく波打たせて、区画の色も同じ曲線で切り替える。
 * フリル 1 つの構造（上から）:
 *   - 上のセクションの色で塗った部分（境目の線からフリルの帯まで。継ぎ目を隠す）
 *   - 帯（ステッチ入り）。フリル 1 つごとに少したわんでいて、並べるとスカートの裾のように丸く連なる
 *   - ギャザーを寄せた布。裾は同じ大きさの丸い山が並び、山と山の間は布の裏が少し見える巻き込み
 * 線はすべて指定色のふちどり。横に並べたとき継ぎ目に縦線が出ないよう、左右の端には線を引かない。
 *
 * 各パスを下から上へ描き、次のセクションの色につなげる。
 */

type RuffleSize = {
	/** フリル 1 つの幅 */
	width: number;
	/** 裾の山の数 */
	lobes: number;
	/** 境目の線より上に塗り足す高さ（継ぎ目を隠す） */
	overlap: number;
	/** 帯のたわみ（まん中がどれだけ下がるか） */
	sag: number;
	/** 帯の太さ */
	band: number;
	/** 帯から裾までの布の長さ */
	length: number;
	/** 裾の山の深さ */
	lobeDepth: number;
};

export const NARROW_FRILL: RuffleSize = {
	width: 400, lobes: 11, overlap: 2, sag: 34, band: 6, length: 10, lobeDepth: 8,
};
export const WIDE_FRILL: RuffleSize = {
	width: 1440, lobes: 32, overlap: 2, sag: 58, band: 8, length: 12, lobeDepth: 11,
};

export const ruffleHeight = (size: RuffleSize) =>
	size.overlap + size.sag + size.band + size.length + size.lobeDepth + 4;

const r1 = (n: number) => Math.round(n * 10) / 10;

// 先端がこれ以上はみ出さないように、セクション間の余白にも同じ値を使う。
export const FRILL_MAX_LIFT = 15;

export function ruffleGeometry(size: RuffleSize, lift?: (progress: number) => number) {
	const { width: w, lobes, overlap, sag, band, length, lobeDepth } = size;
	const lobe = w / lobes;

	// 帯から裾まで、同じ大きな波に沿わせる。
	const bandTop = (x: number) => {
		const progress = x / w;
		const resting = overlap + (sag / 2) * (1 + Math.sin(2 * Math.PI * (1.65 * progress + 0.09)));
		return Math.max(1, resting + (lift?.(progress) ?? 0));
	};
	const bandBottom = (x: number) => bandTop(x) + band;
	// 裾: 丸い山が並び、山と山の間は上にきゅっと寄る
	const hem = (x: number) => bandBottom(x) + length + lobeDepth * Math.abs(Math.sin((Math.PI * x) / lobe)) ** 0.7;

	const segments = lobes * 6;
	const xs = Array.from({ length: segments + 1 }, (_, i) => (i * w) / segments);
	const line = (f: (x: number) => number, from = xs) =>
		from.map((x, i) => `${i === 0 ? "M" : "L"}${r1(x)},${r1(f(x))}`).join(" ");
	const along = (f: (x: number) => number, from = xs) => from.map((x) => `L${r1(x)},${r1(f(x))}`).join(" ");
	const back = [...xs].reverse();

	// 上のセクションの色: 上端から帯の上端まで
	const section = `M0,0 L${w},0 ${along(bandTop, back)} Z`;
	// 布（帯＋ギャザー）
	const fabric = `${line(bandTop)} ${along(hem, back)} Z`;

	// ギャザーのひだ: 帯から裾の谷へ細くのびる影（谷ごとに濃く、山のまん中に薄く）
	const fold = (x: number, strength: number, reach: number) => {
		const top = bandBottom(x) + 1;
		const bottom = top + (hem(x) - top) * reach;
		const spread = lobe * 0.12 * strength;
		return `M${r1(x - 1)},${r1(top)} L${r1(x + 1)},${r1(top)} Q${r1(x + spread * 0.6)},${r1((top + bottom) / 2)} ${r1(x + spread)},${r1(bottom)} L${r1(x - spread)},${r1(bottom)} Q${r1(x - spread * 0.6)},${r1((top + bottom) / 2)} ${r1(x - 1)},${r1(top)} Z`;
	};
	const joins = Array.from({ length: lobes + 1 }, (_, i) => i * lobe);
	const middles = Array.from({ length: lobes }, (_, i) => (i + 0.5) * lobe);
	const deepFolds = joins.map((x) => fold(x, 1, 0.92)).join(" ");
	const lightFolds = middles.map((x) => fold(x, 0.55, 0.7)).join(" ");

	// 谷の巻き込み（布の裏が少し見える）
	const tucks = joins
		.map((x) => {
			const y = hem(x);
			return `M${r1(x - 6)},${r1(y + 3)} Q${r1(x)},${r1(y - 7)} ${r1(x + 6)},${r1(y + 3)}`;
		})
		.join(" ");

	return [section, fabric, deepFolds, lightFolds, line(bandTop), line(bandBottom),
		line((x) => bandTop(x) + band / 2), line(hem), tucks];
}

export function rufflePaths(size: RuffleSize) {
	const [section, fabric, folds, lightFolds, bandStart, bandEnd, stitch, hem, tucks] = ruffleGeometry(size);
	const stroke = `fill="none" stroke="var(--frill-outline)" stroke-linecap="round" stroke-linejoin="round"`;

	// 下側の区画へ向かって帯がつながるように描画方向を反転。
	return `<g transform="translate(0,${ruffleHeight(size)}) scale(1,-1)">
		<path d="${section}" fill="var(--frill-fill)"/>
		<path d="${fabric}" fill="var(--frill-fabric)"/>
		<path d="${folds}" fill="var(--frill-outline)" fill-opacity="0.16"/>
		<path d="${lightFolds}" fill="var(--frill-outline)" fill-opacity="0.09"/>
		<path d="${bandStart}" ${stroke} stroke-width="2"/>
		<path d="${bandEnd}" ${stroke} stroke-width="1.6"/>
		<path d="${stitch}" ${stroke} stroke-width="1.3" stroke-dasharray="6 5"/>
		<path d="${hem}" ${stroke} stroke-width="2.2"/>
		<path d="${tucks}" fill="var(--frill-outline)" fill-opacity="0.18" stroke="var(--frill-outline)" stroke-width="1.6" stroke-linecap="round"/>
	</g>`;
}

/** #rrggbb 同士を混ぜる（t = 0 で a、1 で b） */
export function mixHex(a: string, b: string, t: number) {
	const parse = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
	const [ca, cb] = [parse(a), parse(b)];
	return `#${ca
		.map((v, i) =>
			Math.round(v + (cb[i] - v) * t)
				.toString(16)
				.padStart(2, "0"),
		)
		.join("")}`;
}
