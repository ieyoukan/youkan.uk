import { defineConfig } from "@pandacss/dev";
import {
	BUTTON_BG,
	BUTTON_ICON,
	BUTTON_TEXT,
	CURSOR_BURST,
	CURSOR_RIPPLE,
	FONT_BODY,
	FOOTER_BG,
	GOODS_BORDER,
	GOODS_HOVER_SHADOW,
	GOODS_SHADOW,
	GOODS_SURFACE,
	HISTORY_ACCENT,
	HISTORY_BORDER,
	HISTORY_LINE,
	HISTORY_SHADOW,
	HISTORY_SURFACE,
	HOME_BACKGROUND,
	HOME_COLORS,
	HOME_FRAME_SHADOW,
	HOME_HEADER_BACKGROUND,
	HOME_PORTRAIT_SHADOW,
	SECTION_DARK_BG,
	SECTION_LIGHT_BG,
	SECTION_LIGHT_BOT,
	SECTION_LIGHT_TOP,
	SERVER_PHOTO_FRAME,
	SERVER_PHOTO_SURFACE,
	TEXT_BODY,
	TEXT_MUTED,
	TEXT_PRIMARY,
	TEXT_SECONDARY,
	WAVE_DOT,
	YOKAN_FLAVORS,
} from "./src/consts/theme";

// ようかんの味: [data-flavor="azuki"] などを付けた要素の中のようかんがその色になる（Yokan.astro）
const yokanFlavorCss = Object.fromEntries(
	Object.entries(YOKAN_FLAVORS).map(([name, c]) => [
		`[data-flavor="${name}"]`,
		{
			"--yk-top": c.top,
			"--yk-face": c.face,
			"--yk-side": c.side,
			"--yk-texture": c.texture,
			"--yk-texture-size": c.textureSize,
		},
	]),
);

export default defineConfig({
	preflight: true,

	include: ["./src/**/*.{js,jsx,ts,tsx,astro}"],

	exclude: [],

	theme: {
		extend: {
			// css() の中では theme.ts の定数を import して使わず、ここのトークンを名前で参照する
			// （import した値は Panda がビルド時に読み取れず、CSS が生成されないため）
			tokens: {
				fonts: {
					body: { value: FONT_BODY },
				},
				shadows: {
					history: { value: HISTORY_SHADOW },
					goods: { value: GOODS_SHADOW },
					goodsHover: { value: GOODS_HOVER_SHADOW },
					homeFrame: { value: HOME_FRAME_SHADOW },
					homePortrait: { value: HOME_PORTRAIT_SHADOW },
				},
				gradients: {
					button: { value: BUTTON_BG },
					home: { value: HOME_BACKGROUND },
					homeHeader: { value: HOME_HEADER_BACKGROUND },
				},
				colors: {
					home: Object.fromEntries(Object.entries(HOME_COLORS).map(([key, value]) => [key, { value }])),
					history: {
						surface: { value: HISTORY_SURFACE },
						border: { value: HISTORY_BORDER },
						accent: { value: HISTORY_ACCENT },
						line: { value: HISTORY_LINE },
					},
					goods: {
						surface: { value: GOODS_SURFACE },
						border: { value: GOODS_BORDER },
					},
					section: {
						lightBg:  { value: SECTION_LIGHT_BG },
						lightTop: { value: SECTION_LIGHT_TOP },
						lightBot: { value: SECTION_LIGHT_BOT },
						darkBg:   { value: SECTION_DARK_BG },
					},
					serverPhoto: {
						frame: { value: SERVER_PHOTO_FRAME },
						surface: { value: SERVER_PHOTO_SURFACE },
					},
					wave: {
						dot: { value: WAVE_DOT },
					},
					cursor: {
						ripple: { value: CURSOR_RIPPLE },
						burst: { value: CURSOR_BURST },
					},
					footer: {
						bg: { value: FOOTER_BG },
					},
					button: {
						text: { value: BUTTON_TEXT },
						icon: { value: BUTTON_ICON },
					},
					text: {
						primary:   { value: TEXT_PRIMARY },
						secondary: { value: TEXT_SECONDARY },
						body:      { value: TEXT_BODY },
						muted:     { value: TEXT_MUTED },
					},
				},
			},
			keyframes: {
				portraitIn: {
					from: { transform: "translateY(12px)" },
					to: { transform: "translateY(0)" },
				},
				polaroidFall: {
					from: { transform: "rotate(var(--polaroid-tilt))", opacity: "1" },
					to: { transform: "translateY(70vh) rotate(20deg)", opacity: "0" },
				},
				polaroidDrop: {
					"0%": { transform: "translateY(-70vh) rotate(-16deg)", opacity: "0" },
					"55%": { transform: "translateY(12px) rotate(-1deg)", opacity: "1" },
					"78%": { transform: "translateY(-6px) rotate(-4deg)" },
					"100%": { transform: "rotate(var(--polaroid-tilt))", opacity: "1" },
				},
				waterDrop: {
					"0%": { transform: "translate(-50%, -50%) scale(0.2)", opacity: "0.6" },
					"100%": { transform: "translate(-50%, -50%) scale(4)", opacity: "0" },
				},
				burstOut: {
					"0%": { transform: "translate(-50%, -50%) scale(0.2)", opacity: "1" },
					"100%": { transform: "translate(-50%, -50%) scale(2.5)", opacity: "0" },
				},
			},
		},
	},

	globalCss: {
		"html, body": {
			backgroundColor: "transparent", color: "text.primary", fontFamily: "body",
			minHeight: "100vh", margin: 0,
		},
		body: { overflowX: "clip", wordBreak: "auto-phrase" },
		html: { overflowX: "clip" },
		"html:not([data-cursor-active]) :is(a, button, [role=button])": { cursor: "pointer !important" },
		":where(a, button, input, select, textarea, [tabindex]):focus-visible": {
			outline: "3px solid token(colors.button.text)", outlineOffset: "4px",
		},
		"[data-cursor-active], [data-cursor-active] *": { cursor: "none !important" },
		".cursor-ripple, .cursor-burst": {
			position: "fixed", pointerEvents: "none", borderRadius: "50%",
		},
		".cursor-ripple": {
			zIndex: 9997, width: "10px", height: "10px", backgroundColor: "cursor.ripple",
			animation: "waterDrop 0.75s ease-out forwards",
		},
		".cursor-burst": {
			zIndex: 9998, width: "28px", height: "28px", border: "2px solid token(colors.cursor.burst)",
			animation: "burstOut 0.45s ease-out forwards",
		},
		"@media (prefers-reduced-motion: no-preference)": {
			html: { scrollBehavior: "smooth" },
		},
		"@media (prefers-reduced-motion: reduce)": {
			"*, *::before, *::after": {
				animationDuration: "0.01ms !important", animationIterationCount: "1 !important",
				transitionDuration: "0.01ms !important", scrollBehavior: "auto !important",
			},
		},
		// ようかんのデフォルトは小豆
		":root": {
			"--yk-top": YOKAN_FLAVORS.azuki.top,
			"--yk-face": YOKAN_FLAVORS.azuki.face,
			"--yk-side": YOKAN_FLAVORS.azuki.side,
			"--yk-texture": YOKAN_FLAVORS.azuki.texture,
			"--yk-texture-size": YOKAN_FLAVORS.azuki.textureSize,
		},
		...yokanFlavorCss,
		// スクロールバーをサイトの雰囲気（ピンク〜水色）に合わせる
		"::-webkit-scrollbar": {
			width: "6px",
		},
		"::-webkit-scrollbar-track": {
			background: "transparent",
		},
		"::-webkit-scrollbar-thumb": {
			background: "linear-gradient(180deg, rgba(255,182,213,0.8), rgba(180,220,255,0.8))",
			borderRadius: "999px",
		},
		"::-webkit-scrollbar-thumb:hover": {
			background: "linear-gradient(180deg, rgba(255,150,190,1), rgba(140,200,255,1))",
		},
	},

	outdir: "styled-system",
});
