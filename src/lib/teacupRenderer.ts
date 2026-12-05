import {
	ACESFilmicToneMapping,
	DirectionalLight,
	HemisphereLight,
	MathUtils,
	Mesh,
	OrthographicCamera,
	Scene,
	SRGBColorSpace,
	WebGLRenderer,
} from "three";
import { TEACUP_COLORS } from "../consts/theme";
import { createTeacupModel } from "./teacupModel";

/** 操作時だけ 1 回転し、止まったら描画も止める。影マップ・外部テクスチャは使わない。 */
export function mountTeacup(canvas: HTMLCanvasElement, button: HTMLButtonElement) {
	const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
	renderer.outputColorSpace = SRGBColorSpace;
	renderer.toneMapping = ACESFilmicToneMapping;
	const scene = new Scene();
	const cup = createTeacupModel();
	const restingAngle = MathUtils.degToRad(-12);
	cup.rotation.set(0, restingAngle, 0);
	cup.position.set(-0.20, -0.55, 0);
	scene.add(cup);
	scene.add(new HemisphereLight(TEACUP_COLORS.light, TEACUP_COLORS.shade, 1.1));
	const key = new DirectionalLight(TEACUP_COLORS.light, 3.0);
	key.position.set(-3, 5, 5);
	scene.add(key);
	const fill = new DirectionalLight(TEACUP_COLORS.rim, 0.8);
	fill.position.set(3, 1, -2);
	scene.add(fill);
	const camera = new OrthographicCamera(-1.75, 1.75, 1.65, -1.65, 0.1, 20);
	camera.position.set(0, 3.5, 6);
	camera.lookAt(0, 0, 0);
	let disposed = false;
	let frame: number | null = null;
	const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
	const render = () => {
		if (disposed || document.hidden) return;
		renderer.render(scene, camera);
		button.dataset.cupReady = "";
	};
	// 回転中は寸法計算やキャンバスの再確保をせず、必要なフレームだけ描く。
	const resize = () => {
		if (disposed || document.hidden) return;
		const { width, height } = canvas.getBoundingClientRect();
		if (!width || !height) return;
		renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
		renderer.setSize(width, height, false);
		const halfHeight = 1.65;
		camera.left = -halfHeight * width / height;
		camera.right = halfHeight * width / height;
		camera.updateProjectionMatrix();
		render();
	};
	let spinStartedAt: number | null = null;
	let tiltFrom = 0;
	let tiltTarget = 0;
	let tiltStartedAt = 0;
	let hovered = false;
	let focused = false;
	const ease = (t: number) => t * t * (3 - 2 * t);
	const tick = (now: number) => {
		frame = null;
		let moving = false;
		if (spinStartedAt !== null) {
			const progress = Math.min((now - spinStartedAt) / 1100, 1);
			cup.rotation.y = restingAngle + Math.PI * 2 * ease(progress);
			if (progress < 1) moving = true;
			else {
				spinStartedAt = null;
				cup.rotation.y = restingAngle;
				delete button.dataset.cupSpinning;
			}
		}
		const tiltProgress = Math.min((now - tiltStartedAt) / 260, 1);
		cup.rotation.z = tiltFrom + (tiltTarget - tiltFrom) * ease(tiltProgress);
		if (tiltProgress < 1 && tiltFrom !== tiltTarget) moving = true;
		render();
		if (moving) frame = requestAnimationFrame(tick);
	};
	const schedule = () => {
		if (frame === null) frame = requestAnimationFrame(tick);
	};
	const stopMotion = () => {
		if (frame !== null) cancelAnimationFrame(frame);
		frame = null;
		spinStartedAt = null;
		cup.rotation.y = restingAngle;
		cup.rotation.z = 0;
		tiltFrom = 0;
		tiltTarget = 0;
		delete button.dataset.cupSpinning;
	};
	const updateTilt = () => {
		if (disposed || document.hidden || reducedMotion.matches) return;
		tiltFrom = cup.rotation.z;
		tiltTarget = hovered || focused ? MathUtils.degToRad(-20) : 0;
		tiltStartedAt = performance.now();
		schedule();
	};
	const spin = () => {
		if (disposed || document.hidden || reducedMotion.matches || spinStartedAt !== null || !button.hasAttribute("data-cup-ready")) return;
		spinStartedAt = performance.now();
		button.dataset.cupSpinning = "";
		schedule();
	};
	const onPointerEnter = (event: PointerEvent) => {
		if (event.pointerType === "mouse") { hovered = true; updateTilt(); }
	};
	const onPointerLeave = () => { hovered = false; updateTilt(); };
	const onFocus = () => { focused = button.matches(":focus-visible"); updateTilt(); };
	const onBlur = () => { focused = false; updateTilt(); };
	const onVisibilityChange = () => {
		stopMotion();
		resize();
	};
	const onMotionChange = () => {
		stopMotion();
		render();
	};
	const onContextLost = (event: Event) => {
		event.preventDefault();
		stopMotion();
		delete button.dataset.cupReady;
	};
	canvas.addEventListener("webglcontextlost", onContextLost);
	canvas.addEventListener("webglcontextrestored", resize);
	document.addEventListener("visibilitychange", onVisibilityChange);
	reducedMotion.addEventListener("change", onMotionChange);
	button.addEventListener("pointerenter", onPointerEnter);
	button.addEventListener("pointerleave", onPointerLeave);
	button.addEventListener("focus", onFocus);
	button.addEventListener("blur", onBlur);
	button.addEventListener("click", spin);
	const observer = new ResizeObserver(resize);
	observer.observe(canvas);
	try {
		resize();
	} catch (error) {
		dispose();
		throw error;
	}
	function dispose() {
		if (disposed) return;
		disposed = true;
		stopMotion();
		observer.disconnect();
		canvas.removeEventListener("webglcontextlost", onContextLost);
		canvas.removeEventListener("webglcontextrestored", resize);
		document.removeEventListener("visibilitychange", onVisibilityChange);
		reducedMotion.removeEventListener("change", onMotionChange);
		button.removeEventListener("pointerenter", onPointerEnter);
		button.removeEventListener("pointerleave", onPointerLeave);
		button.removeEventListener("focus", onFocus);
		button.removeEventListener("blur", onBlur);
		button.removeEventListener("click", spin);
		cup.traverse(object => {
			if (!(object instanceof Mesh)) return;
			object.geometry.dispose();
			for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
		});
		renderer.dispose();
		delete button.dataset.cupReady;
	}
	return dispose;
}
