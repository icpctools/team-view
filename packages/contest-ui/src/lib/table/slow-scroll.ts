/**
 * Slow, timed scrolling. Browser 'smooth' scrolling is fast and its speed can't be
 * controlled, so this animates scrolling directly at a given speed.
 */

export interface SlowScrollOptions {
	/** Average scroll speed in pixels per second. Defaults to 150. */
	speed?: number;
	/** Minimum duration in milliseconds, so short scrolls aren't abrupt. Defaults to 1000. */
	minDuration?: number;
}

// in-progress scroll per element, so a new scroll replaces (rather than fights) the old one
const active = new WeakMap<HTMLElement, () => void>();

/** Cancel any slow scroll in progress on the given element. */
export function cancelSlowScroll(el: HTMLElement): void {
	active.get(el)?.();
}

/**
 * Slowly scroll an element to the given scrollTop. Any previous slow scroll on the same element
 * is cancelled, as is this one if the user scrolls with the wheel, touch, or keyboard.
 * Returns a function to cancel this scroll. onFinish receives false if it was interrupted.
 */
export function slowScrollTo(
	el: HTMLElement,
	top: number,
	options: SlowScrollOptions = {},
	onFinish?: (completed: boolean) => void
): () => void {
	const { speed = 150, minDuration = 1000 } = options;

	cancelSlowScroll(el);

	const start = el.scrollTop;
	const end = Math.max(0, Math.min(top, el.scrollHeight - el.clientHeight));
	const distance = end - start;
	if (Math.abs(distance) < 1) {
		onFinish?.(true);
		return () => {};
	}

	const duration = Math.max(minDuration, (Math.abs(distance) / speed) * 1000);
	let startTime: number | undefined;
	let frame = 0;

	const finish = (completed: boolean) => {
		if (active.get(el) !== cancel) return;

		cancelAnimationFrame(frame);
		el.removeEventListener('wheel', cancel);
		el.removeEventListener('touchstart', cancel);
		el.removeEventListener('keydown', cancel);
		active.delete(el);
		onFinish?.(completed);
	};
	const cancel = () => finish(false);
	el.addEventListener('wheel', cancel, { passive: true });
	el.addEventListener('touchstart', cancel, { passive: true });
	el.addEventListener('keydown', cancel);
	active.set(el, cancel);

	const step = (now: number) => {
		startTime ??= now;
		const t = Math.min(1, (now - startTime) / duration);
		// ease in-out so it starts and stops gently
		const eased = 0.5 - Math.cos(Math.PI * t) / 2;
		el.scrollTop = start + distance * eased;
		if (t < 1) {
			frame = requestAnimationFrame(step);
		} else {
			finish(true);
		}
	};
	frame = requestAnimationFrame(step);
	return cancel;
}
