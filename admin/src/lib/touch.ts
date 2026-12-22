/** Le microinterazioni con GSAP: brevi, sempre in risposta a un gesto, spente con "riduci movimento". */
import gsap from 'gsap';
import { calm, spatial } from './motion.ts';

/** I pezzi di una scheda che si apre arrivano uno dopo l'altro. `data-moving` dice ai test di aspettare. */
export function cascade(node: HTMLElement): (() => void) | undefined {
	if (calm()) return undefined;
	node.dataset['moving'] = '';
	const tween = gsap.from(node.children, {
		y: 20,
		opacity: 0,
		duration: 0.6,
		ease: spatial,
		stagger: 0.05,
		delay: 0.1,
		clearProps: 'all',
		onComplete: () => {
			node.removeAttribute('data-moving');
		}
	});
	return () => {
		tween.kill();
	};
}

/** Un numero che cambia: sale o scende di un soffio, dalla parte giusta. */
export function step(node: Element | undefined, up: boolean): void {
	if (!node || calm()) return;
	gsap.fromTo(
		node,
		{ y: up ? 10 : -10, opacity: 0.3 },
		{ y: 0, opacity: 1, duration: 0.35, ease: spatial, overwrite: true, clearProps: 'all' }
	);
}

/** Qualcosa non va: il campo fa cenno di no. */
export function refuse(node: Element | null | undefined): void {
	if (!node || calm()) return;
	gsap.fromTo(
		node,
		{ x: 0 },
		{ keyframes: { x: [0, -8, 7, -5, 3, 0] }, duration: 0.45, clearProps: 'transform' }
	);
}

/** Salvato: la riga del libro lo conferma. */
export function confirm(node: Element | null | undefined): void {
	if (!node || calm()) return;
	gsap.fromTo(
		node,
		{ scale: 0.98 },
		{ scale: 1, duration: 0.7, ease: 'elastic.out(1, 0.5)', clearProps: 'transform' }
	);
}
