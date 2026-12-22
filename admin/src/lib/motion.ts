import type { TransitionConfig } from 'svelte/transition';

/**
 * Le molle dell'app Android (ui/theme/Theme.kt, Motion) come funzioni di easing per le transizioni di Svelte.
 * Una molla smorzata va da 0 a 1; il tempo è normalizzato, quindi la durata la decide chi la usa.
 */
function dampedSpring(damping: number, settle: number): (t: number) => number {
	const omega = settle / damping;
	const omegaD = omega * Math.sqrt(1 - damping * damping);
	const ratio = damping / Math.sqrt(1 - damping * damping);
	return (t) => {
		if (t <= 0) return 0;
		if (t >= 1) return 1;
		const decay = Math.exp(-damping * omega * t);
		return 1 - decay * (Math.cos(omegaD * t) + ratio * Math.sin(omegaD * t));
	};
}

/** Posizione e dimensione: morbida, con appena un accenno di rimbalzo (Motion.spatial, smorzamento 0,9). */
export const spatial = dampedSpring(0.9, 6.5);

/** Ciò che si apre da un elemento toccato, come la scheda del libro (Motion.container, smorzamento 0,95). */
export const container = dampedSpring(0.95, 6.5);

/**
 * Altezze e opacità: nessun rimbalzo (Motion.effects, smorzamento critico), quindi il valore non scende mai
 * sotto zero né supera la meta. Una molla che rimbalza, su un'altezza in chiusura, chiederebbe al browser
 * un'altezza negativa.
 */
export function effects(t: number): number {
	if (t <= 0) return 0;
	if (t >= 1) return 1;
	const settle = (x: number) => 1 - (1 + 7 * x) * Math.exp(-7 * x);
	return settle(t) / settle(1);
}

interface GrowParams {
	/** Il rettangolo da cui nasce (e in cui rientra) l'elemento; null se non c'è, per esempio da un link. */
	from: DOMRect | null;
	duration?: number;
}

/**
 * La trasformazione "contenitore" di Material: la scheda nasce dalla riga toccata e alla chiusura ci rientra.
 * Non si deforma mai: resta ferma e a misura, e se ne scopre un rettangolo arrotondato che parte dalla riga
 * e si allarga fino alla scheda intera, mentre lei sale di poco al suo posto.
 */
export function growFrom(node: Element, { from, duration = 700 }: GrowParams): TransitionConfig {
	const to = node.getBoundingClientRect();
	if (!from || to.width === 0 || to.height === 0) {
		return {
			duration: ms(duration),
			easing: container,
			css: (t, u) => `opacity: ${String(t)}; transform: translateY(${String(16 * u)}px)`
		};
	}
	// Quanto la riga è "dentro" la scheda da ogni lato; mai negativo, se la riga è più larga.
	const top = Math.max(from.top - to.top, 0);
	const right = Math.max(to.right - from.right, 0);
	const bottom = Math.max(to.bottom - from.bottom, 0);
	const left = Math.max(from.left - to.left, 0);
	const px = (value: number) => `${value.toFixed(1)}px`;
	return {
		duration: ms(duration),
		easing: container,
		css: (t, u) => {
			// La molla supera la meta di un soffio: il ritaglio si ferma a zero invece di diventare negativo.
			const k = Math.max(u, 0);
			return (
				`clip-path: inset(${px(top * k)} ${px(right * k)} ${px(bottom * k)} ${px(left * k)} round 28px); ` +
				`transform: translateY(${px(12 * u)}); opacity: ${String(Math.min(1, 0.4 + t))}`
			);
		}
	};
}

/**
 * Un pulsante che diventa ciò che apre: l'elemento parte con posizione, misura e colore del pulsante premuto
 * (`from`) e si allarga fino al suo posto, schiarendo verso il suo colore. Il contenuto compare solo
 * nell'ultimo tratto, quando la forma è quasi quella finale, così non si vede mai deformato.
 */
export function morphFrom(node: Element, { from, duration = 650 }: GrowParams): TransitionConfig {
	const to = node.getBoundingClientRect();
	if (!from || to.width === 0 || to.height === 0) {
		return { duration: ms(300), easing: effects, css: (t) => `opacity: ${String(t)}` };
	}
	const dx = from.left - to.left;
	const dy = from.top - to.top;
	const sx = from.width / to.width;
	const sy = from.height / to.height;
	return {
		duration: ms(duration),
		easing: container,
		css: (t, u) => {
			const k = Math.min(Math.max(u, 0), 1);
			const content = Math.min(Math.max((t - 0.6) / 0.4, 0), 1);
			return (
				`transform-origin: top left; ` +
				`transform: translate(${(dx * u).toFixed(1)}px, ${(dy * u).toFixed(1)}px) ` +
				`scale(${(sx + (1 - sx) * t).toFixed(4)}, ${(sy + (1 - sy) * t).toFixed(4)}); ` +
				`background-color: color-mix(in srgb, var(--md-primary) ${(k * 100).toFixed(1)}%, var(--md-primary-container)); ` +
				`--morph-content: ${content.toFixed(3)}`
			);
		}
	};
}

/**
 * Il riquadro accanto alla scheda se ne va: si stringe e lascia il posto ai campi, che si allargano con lui.
 * Il suo contenuto tiene la misura di prima, così non va a capo mentre si chiude.
 */
export function foldAside(node: HTMLElement): TransitionConfig {
	const before = node.previousElementSibling;
	// Su uno schermo stretto sta sotto, non accanto: si chiude in altezza.
	const below = before !== null && node.getBoundingClientRect().top >= before.getBoundingClientRect().bottom;
	const width = node.offsetWidth;
	const height = node.offsetHeight;
	const inner = node.firstElementChild;
	if (inner instanceof HTMLElement) inner.style.minWidth = `${String(width)}px`;
	return {
		duration: ms(550),
		easing: effects,
		css: (t, u) =>
			`overflow: hidden; opacity: ${String(t)}; min-width: 0; ` +
			(below
				? `height: ${String(height * t)}px; margin-top: ${String(-24 * u)}px`
				: `flex: 0 0 ${String(width * t)}px; margin-left: ${String(-24 * u)}px`)
	};
}

/** Chi ha chiesto meno movimento. */
export function calm(): boolean {
	return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Una durata, oppure nulla per chi ha chiesto meno movimento. */
export function ms(duration: number): number {
	return calm() ? 0 : duration;
}
