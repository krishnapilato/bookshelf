/**
 * Un tema o una lingua nuovi si aprono in cerchio dal centro, come nell'app (Repaint.kt), dove il browser sa farlo.
 * La scelta va in un cookie: dal prossimo caricamento la pagina parte già così dal server.
 */
import { calm, container } from './motion.ts';

const YEAR_S = 31_536_000;

export function remember(cookie: string, value: string): void {
	document.cookie = `${cookie}=${value}; path=/; max-age=${String(YEAR_S)}; samesite=lax`;
}

export async function repaint(change: () => Promise<void> | void): Promise<void> {
	// Non tutti i browser del personale conoscono le transizioni di pagina.
	if (calm() || !('startViewTransition' in document)) {
		await change();
		return;
	}
	const transition = document.startViewTransition(change);
	await transition.ready;
	const reach = Math.hypot(innerWidth, innerHeight) / 2;
	const steps = Array.from({ length: 21 }, (_, i) => container(i / 20) * reach);
	document.documentElement.animate(
		{ clipPath: steps.map((radius) => `circle(${radius.toFixed(0)}px at 50% 50%)`) },
		{ duration: 900, pseudoElement: '::view-transition-new(root)' }
	);
	await transition.finished;
}
