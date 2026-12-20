// Chi ha chiesto meno movimento vede la pagina ferma, con gli stessi contenuti uno sotto l'altro.
gsap.registerPlugin(ScrollTrigger);

gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
	const root = document.documentElement;
	root.classList.add('motion');

	const lenis = new Lenis({ anchors: true });
	lenis.on('scroll', ScrollTrigger.update);
	const tick = (time) => lenis.raf(time * 1000);
	gsap.ticker.add(tick);
	gsap.ticker.lagSmoothing(0);

	/** Una scena avanza con lo scorrimento, finché resta ferma sullo schermo. */
	const scene = (name) =>
		gsap.timeline({
			defaults: { ease: 'none' },
			scrollTrigger: { trigger: name, start: 'top top', end: 'bottom bottom', scrub: true, invalidateOnRefresh: true },
		});

	// Apertura: le parole salgono e ci si avvicina allo scaffale.
	scene('.hero')
		.to('.opening', { yPercent: -60, opacity: 0, duration: 0.6 }, 0)
		.to('.shelf', { scale: 1.5, yPercent: -32, transformOrigin: '50% 60%', duration: 1 }, 0);

	// App: le schermate passano di lato, come tra due schermate di Material 3.
	const steps = gsap.utils.toArray('.step');
	const screens = gsap.utils.toArray('.phone img');
	gsap.set(steps.slice(1), { opacity: 0, y: 40 });
	gsap.set(screens.slice(1), { xPercent: 100 });
	const app = scene('.app');
	steps.slice(1).forEach((step, i) => {
		const at = i + 0.6;
		app
			.to(steps[i], { opacity: 0, y: -40, duration: 0.2 }, at)
			.to(screens[i], { xPercent: -30, duration: 0.4, ease: 'power2.inOut' }, at)
			.to(screens[i + 1], { xPercent: 0, duration: 0.4, ease: 'power2.inOut' }, at)
			.to(step, { opacity: 1, y: 0, duration: 0.2 }, at + 0.2);
	});
	app.to({}, { duration: 0.5 });

	// Web: scorrendo in verticale la fila si muove in orizzontale.
	const track = document.querySelector('.track');
	const web = scene('.web').to(track, { x: () => innerWidth - track.scrollWidth });

	// Con il tasto Tab si raggiungono anche i link delle card ancora fuori dallo schermo.
	const reveal = ({ target }) => {
		const card = target.closest('article');
		if (!card || !target.matches(':focus-visible')) return;
		const { start, end } = web.scrollTrigger;
		track.parentElement.scrollLeft = 0;
		lenis.scrollTo(start + (end - start) * ([...track.children].indexOf(card) / (track.children.length - 1)), {
			immediate: true,
		});
	};
	track.addEventListener('focusin', reveal);

	// Qualità: la card coperta si fa un po' più piccola, come nella pila dell'app.
	const cards = gsap.utils.toArray('.pile li');
	cards.forEach((card, i) => {
		card.style.setProperty('--i', i);
		const next = cards[i + 1];
		if (next) {
			gsap.to(card, {
				scale: 0.9 + i * 0.02,
				ease: 'none',
				scrollTrigger: { trigger: next, start: 'top 80%', end: 'top 25%', scrub: true },
			});
		}
	});

	// Privacy: da card a schermo intero.
	gsap.from('.panel', {
		clipPath: 'inset(12% 14% 12% 14% round 48px)',
		ease: 'none',
		scrollTrigger: { trigger: '.privacy', start: 'top 80%', end: 'top top', scrub: true },
	});

	// Le parole arrivano quando il pannello è quasi aperto: prima il bordo le taglierebbe.
	gsap.from('.panel > *', {
		opacity: 0,
		ease: 'none',
		scrollTrigger: { trigger: '.privacy', start: 'top 25%', end: 'top top', scrub: true },
	});

	ScrollTrigger.refresh();
	return () => {
		track.removeEventListener('focusin', reveal);
		gsap.ticker.remove(tick);
		lenis.destroy();
		root.classList.remove('motion');
	};
});
