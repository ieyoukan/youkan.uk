import Lenis from "lenis";

/** ホイールを滑らかにし、ページ内リンクの移動はブラウザーに任せる。 */
export function setupSmoothScroll(reducedMotion: MediaQueryList): void {
	let smoothScroll: Lenis | undefined;
	const sync = () => {
		if (reducedMotion.matches) {
			smoothScroll?.destroy();
			smoothScroll = undefined;
		} else {
			smoothScroll ??= new Lenis({
				autoRaf: true,
				allowNestedScroll: true,
				lerp: 0.16,
				virtualScroll: ({ event, deltaX, deltaY }) => !event.shiftKey && Math.abs(deltaY) >= Math.abs(deltaX),
			});
		}
	};
	reducedMotion.addEventListener("change", sync);
	sync();

	const stopWheelAnimation = () => {
		if (smoothScroll?.isScrolling !== "smooth") return;
		smoothScroll.stop();
		smoothScroll.start();
	};
	document.addEventListener("click", event => {
		if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
		const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
		if (link?.hash && link.origin === location.origin && link.pathname === location.pathname && link.search === location.search) {
			stopWheelAnimation();
		}
	});
	window.addEventListener("popstate", stopWheelAnimation);
}
