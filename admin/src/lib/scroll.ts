/**
 * Lo scorrimento della pagina: Lenis lo rende morbido, GSAP gli dà il tempo, così schede e intestazione si muovono
 * nello stesso fotogramma. Con "riduci movimento" resta quello del browser.
 */
import gsap from 'gsap';
import Lenis from 'lenis';
import { calm, container } from './motion.ts';

let lenis: Lenis | undefined;

export function smoothScroll(): () => void {
	if (calm()) return () => undefined;
	const own = new Lenis({
		// Ciò che scorre per conto suo: schede, finestre, menu.
		prevent: (node) => node.matches('[role="dialog"], [role="menu"], dialog')
	});
	const tick = (seconds: number): void => {
		own.raf(seconds * 1000);
	};
	lenis = own;
	// Per primo: chi disegna dopo trova già la posizione nuova.
	gsap.ticker.add(tick, false, true);
	gsap.ticker.lagSmoothing(0);
	return () => {
		gsap.ticker.remove(tick);
		own.destroy();
		lenis = undefined;
	};
}

/** Con una scheda aperta la pagina sotto sta ferma. */
export function holdScroll(held: boolean): void {
	if (held) lenis?.stop();
	else lenis?.start();
}

export function jumpTo(y: number): void {
	if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
	else window.scrollTo({ top: y });
}

/** Da lontano si arriva subito vicino e si scorre solo l'ultimo tratto: diecimila libri non si ripercorrono. */
export function glideTo(y: number): void {
	const near = innerHeight * 1.5;
	const way = y - scrollY;
	if (Math.abs(way) > near) jumpTo(y - Math.sign(way) * near);
	if (lenis) lenis.scrollTo(y, { duration: 0.9, easing: container, force: true });
	else window.scrollTo({ top: y });
}
