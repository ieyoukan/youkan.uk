import { FRILL_MAX_LIFT, NARROW_FRILL, ruffleGeometry, WIDE_FRILL } from "./frill";

const SVG_NS = "http://www.w3.org/2000/svg";
const POINTER_RANGE = 140;
const FRAME_INTERVAL = 1000 / 30;

function addMotionLayer(svg: SVGSVGElement, original: SVGUseElement) {
	const symbol = document.querySelector<SVGSymbolElement>(original.getAttribute("href") ?? "");
	const drawing = symbol?.querySelector("g");
	if (!symbol || !drawing) return null;

	const layer = document.createElementNS(SVG_NS, "svg");
	layer.setAttribute("viewBox", symbol.getAttribute("viewBox") ?? "");
	layer.setAttribute("preserveAspectRatio", "none");
	layer.setAttribute("width", "100%");
	layer.setAttribute("height", "100%");
	layer.setAttribute("overflow", "visible");
	layer.setAttribute("data-frill-hidden", "");
	layer.append(drawing.cloneNode(true));
	svg.append(layer);

	return { layer, paths: Array.from(layer.querySelectorAll("path")) };
}

export function mountFrillMotion() {
	const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
	const hover = window.matchMedia("(any-hover: hover)");
	const edges = Array.from(document.querySelectorAll<SVGSVGElement>("[data-section-frill]")).flatMap((svg, index) => {
		const original = svg.querySelector("use");
		if (!original) return [];
		return [{
			svg,
			original,
			order: Math.floor(index / 2),
			size: svg.dataset.sectionFrill === "wide" ? WIDE_FRILL : NARROW_FRILL,
			motion: null as ReturnType<typeof addMotionLayer>,
			isMoving: false,
		}];
	});
	if (!edges.length) return;

	const visible = new Set<SVGSVGElement>();
	let lastScroll = window.scrollY;
	let scrollForce = 0;
	let pointer: { x: number; y: number } | undefined;
	let pointerForce = 0;
	let frame = 0;
	let lastFrame = 0;

	function restore(edge: (typeof edges)[number]) {
		if (!edge.isMoving) return;
		edge.motion?.layer.setAttribute("data-frill-hidden", "");
		edge.original.removeAttribute("data-frill-hidden");
		edge.isMoving = false;
	}

	function paint(now: number) {
		frame = 0;
		if (now - lastFrame < FRAME_INTERVAL - 1) {
			schedule();
			return;
		}
		const elapsed = lastFrame ? now - lastFrame : FRAME_INTERVAL;
		lastFrame = now;
		const fallen = Math.pow(0.86, elapsed / FRAME_INTERVAL);
		scrollForce *= fallen;
		pointerForce *= fallen;
		const scrolling = Math.abs(scrollForce) > 0.3;
		const point = pointerForce > 0.3 ? pointer : undefined;
		let pointerMovedFrill = false;
		const phase = now * 0.007;

		for (const edge of edges) {
			if (!visible.has(edge.svg) || (!scrolling && !point)) {
				restore(edge);
				continue;
			}
			const box = edge.svg.getBoundingClientRect();
			const near = point ? Math.max(0, 1 - Math.abs(point.y - box.top - box.height / 2) / POINTER_RANGE) : 0;
			if (!scrolling && !near) {
				restore(edge);
				continue;
			}
			edge.motion ??= addMotionLayer(edge.svg, edge.original);
			if (!edge.motion) continue;

			if (near) pointerMovedFrill = true;
			const pointerX = point ? (point.x - box.left) / box.width : 0;
			const x = edge.svg.parentElement?.tagName === "FOOTER" ? 1 - pointerX : pointerX;
			const displacement = ruffleGeometry(edge.size, progress => {
				const distance = progress - x;
				const scrollWave = scrollForce * Math.sin(progress * 11 - phase + edge.order * 1.7);
				const mouseWave = near * pointerForce * Math.exp(-35 * distance ** 2) * Math.cos(distance * 20 + phase);
				return Math.max(-FRILL_MAX_LIFT, Math.min(FRILL_MAX_LIFT, scrollWave + mouseWave));
			});

			for (const [i, path] of edge.motion.paths.entries()) path.setAttribute("d", displacement[i]);
			edge.motion.layer.removeAttribute("data-frill-hidden");
			edge.original.setAttribute("data-frill-hidden", "");
			edge.isMoving = true;
		}

		if (scrolling || pointerMovedFrill) schedule();
		else lastFrame = 0;
	}

	function schedule() {
		if (!frame && !reducedMotion.matches && visible.size && !document.hidden) {
			frame = requestAnimationFrame(paint);
		}
	}

	function stop() {
		cancelAnimationFrame(frame);
		frame = 0;
		lastFrame = 0;
		scrollForce = 0;
		pointerForce = 0;
		pointer = undefined;
		lastScroll = window.scrollY;
		for (const edge of edges) restore(edge);
	}

	const observer = new IntersectionObserver(entries => {
		for (const entry of entries) {
			const svg = entry.target as SVGSVGElement;
			if (entry.isIntersecting && entry.boundingClientRect.width > 0) visible.add(svg);
			else visible.delete(svg);
		}
		for (const edge of edges) if (!visible.has(edge.svg)) restore(edge);
		if (visible.size && (Math.abs(scrollForce) > 0.3 || pointerForce > 0.3)) schedule();
	}, { rootMargin: "24px 0px" });
	for (const edge of edges) observer.observe(edge.svg);

	window.addEventListener("scroll", () => {
		const offset = window.scrollY;
		if (!reducedMotion.matches && visible.size) {
			scrollForce = Math.max(-12, Math.min(12, scrollForce * 0.6 + (offset - lastScroll) * 0.25));
			schedule();
		}
		lastScroll = offset;
	}, { passive: true });

	document.addEventListener("pointermove", event => {
		if (event.pointerType !== "mouse" || !hover.matches || reducedMotion.matches || !visible.size) return;
		const distance = pointer ? Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) : 0;
		pointer = { x: event.clientX, y: event.clientY };
		pointerForce = Math.min(13, Math.max(pointerForce, 8 + distance * 0.1));
		schedule();
	}, { passive: true });
	reducedMotion.addEventListener("change", stop);
	document.addEventListener("visibilitychange", stop);
	window.addEventListener("pagehide", stop);
}
