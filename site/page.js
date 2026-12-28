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
			scrollTrigger: {
				trigger: name,
				start: 'top top',
				end: 'bottom bottom',
				scrub: true,
				invalidateOnRefresh: true
			}
		});

	// Apertura: scorrendo passa la giornata, dal mattino al tramonto, e un libro esce, si apre e diventa la pagina.
	// I fotogrammi vengono dallo scaffale 3D vero (scripts/flight.mjs). Dal fotogramma `cut` il libro è da solo:
	// sotto resta lo scaffale senza di lui, che si sfoca, e tra i due piani passa il titolo.
	const small = innerWidth < 860;
	const folder = small ? 'flight-small' : 'flight';
	const last = small ? 48 : 96;
	const cut = small ? 10 : 20;
	const hero = document.querySelector('.hero');
	const stage = hero.querySelector('.stage');
	const front = hero.querySelector('.front');
	const [evening, gap, plate] = ['evening', 'gap', 'plate'].map((name) =>
		Object.assign(new Image(), { src: `${folder}/${name}.webp`, alt: '', className: name })
	);
	hero.querySelector('.back').append(evening, gap, plate);
	const frames = [];
	const flight = { frame: 0 };
	const canvas = front.querySelector('canvas');
	const pen = canvas.getContext('2d');
	const draw = () => {
		let i = Math.round(flight.frame);
		while (i > 0 && !frames[i]) i--;
		pen.clearRect(0, 0, canvas.width, canvas.height);
		if (i > 0) pen.drawImage(frames[i], 0, 0, canvas.width, canvas.height);
		hero.classList.toggle('flying', i > 0);
		hero.classList.toggle('risen', i >= cut);
		// Lo scaffale si sfoca mentre il libro si stacca, in un quinto del volo.
		const soft = gsap.utils.clamp(0, 1, (flight.frame - cut) / (last * 0.2));
		plate.style.opacity = soft;
		gap.style.opacity = 1 - soft;
	};
	for (let i = 1; i <= last; i++) {
		const image = new Image();
		image.src = `${folder}/${i}.webp`;
		image.decode().then(
			() => {
				frames[i] = image;
				draw();
			},
			// Un fotogramma che non arriva si salta: resta quello prima.
			() => {}
		);
	}

	// La pagina destra del libro aperto, in frazioni dell'ultimo fotogramma, misurata sui suoi pixel.
	const leaf = hero.querySelector('.leaf');
	const sentence = leaf.querySelector('p');
	const page = () => {
		const [x, y, w, h] = [front.offsetLeft, front.offsetTop, front.offsetWidth, front.offsetHeight];
		const box = { left: x + 0.527 * w, right: x + 0.754 * w, top: y + 0.226 * h, bottom: y + 0.79 * h };
		return { ...box, width: box.right - box.left, height: box.bottom - box.top };
	};
	const inset = ({ left, right, top, bottom }) =>
		`inset(${top}px ${stage.clientWidth - right}px ${stage.clientHeight - bottom}px ${left}px)`;
	// La frase parte grande quanto la pagina, al suo posto, e arriva a tutto schermo insieme al foglio.
	const shrink = () => page().width / stage.clientWidth;
	const shift = (axis) => () => {
		const box = page();
		return axis === 'x'
			? (box.left + box.right) / 2 - stage.clientWidth / 2
			: (box.top + box.bottom) / 2 - stage.clientHeight / 2;
	};

	// Le parole si accendono una dopo l'altra, sulla pagina.
	const words = sentence.textContent.trim().split(/\s+/);
	sentence.replaceChildren(
		...words.flatMap((word, i) => {
			const span = Object.assign(document.createElement('span'), { className: 'word', textContent: word });
			return i ? [' ', span] : [span];
		})
	);

	gsap
		.timeline({
			defaults: { ease: 'none' },
			scrollTrigger: {
				trigger: hero,
				start: 'top top',
				// L'ultimo schermo serve alla scena dell'app, che sale e copre la pagina.
				end: () => `+=${hero.offsetHeight - 2 * innerHeight}`,
				scrub: true,
				invalidateOnRefresh: true
			}
		})
		// Prima cambia la luce: lo scaffale del mattino diventa quello del tramonto, e il cielo con lui.
		.fromTo(['.dusk', evening], { opacity: 0 }, { opacity: 1, duration: 0.1, ease: 'sine.inOut' }, 0.02)
		.fromTo(
			'.shelf',
			{ yPercent: 100 * parseFloat(getComputedStyle(hero).getPropertyValue('--drop')) },
			{ yPercent: 0, duration: 0.18 },
			0.04
		)
		.to(flight, { frame: last, duration: 0.56, onUpdate: draw }, 0.12)
		// Il titolo si allontana mentre il libro gli sale davanti, e sparisce prima che il libro si apra.
		.to('.opening', { y: -56, scale: 0.94, duration: 0.3 }, 0.12)
		.to('.opening', { autoAlpha: 0, duration: 0.1 }, 0.31)
		// Il frontespizio si svuota, poi la pagina cresce fino a diventare lo schermo.
		.fromTo(leaf, { autoAlpha: 0, clipPath: () => inset(page()) }, { autoAlpha: 1, duration: 0.04 }, 0.7)
		.to(leaf, { clipPath: 'inset(0px 0px 0px 0px)', duration: 0.14, ease: 'power2.inOut' }, 0.75)
		.fromTo(
			sentence,
			{ x: shift('x'), y: shift('y'), scale: shrink },
			{ x: 0, y: 0, scale: 1, duration: 0.14, ease: 'power2.inOut' },
			0.75
		)
		.fromTo(
			sentence.children,
			{ '--lit': 0.5 },
			{ '--lit': 1, duration: 0.02, stagger: { amount: 0.1 } },
			0.88
		);
	gsap.from('.opening > *', { y: 48, opacity: 0, duration: 1.1, stagger: 0.12, ease: 'power3.out' });

	// App: le schermate passano di lato, come tra due schermate di Material 3.
	const steps = gsap.utils.toArray('.step');
	const screens = gsap.utils.toArray('.phone img');
	gsap.set(steps.slice(1), { opacity: 0, y: 40 });
	gsap.set(screens.slice(1), { xPercent: 100 });
	const app = scene('.app');
	// Prima di ogni cambio un dito tocca il punto che porta alla schermata dopo, come nelle registrazioni con i
	// tocchi visibili: arriva, preme, lascia un'onda. Punti misurati sulle schermate vere, in frazioni.
	const taps = [
		[50, 58.5], // Continue as a private person
		[24, 15.5], // il filtro My books
		[45, 83.5] // All together
	];
	const touch = Object.assign(document.createElement('span'), { className: 'touch' });
	touch.setAttribute('aria-hidden', 'true');
	document.querySelector('.phone').append(touch);
	steps.slice(1).forEach((step, i) => {
		const at = i + 0.6;
		const [x, y] = taps[i];
		app
			.set(touch, { left: `${x}%`, top: `${y}%` }, at - 0.34)
			.fromTo(
				touch,
				{ opacity: 0, scale: 1.35 },
				{ opacity: 1, scale: 1, duration: 0.12, ease: 'power2.out' },
				at - 0.34
			)
			.to(touch, { scale: 0.8, duration: 0.06, ease: 'power2.in' }, at - 0.14)
			.fromTo(touch, { '--ring': 0 }, { '--ring': 1, duration: 0.16, ease: 'power2.out' }, at - 0.08)
			.to(touch, { opacity: 0, scale: 0.9, duration: 0.1 }, at + 0.04);
		app
			.to(steps[i], { opacity: 0, y: -40, duration: 0.2 }, at)
			.to(screens[i], { xPercent: -30, duration: 0.4, ease: 'power2.inOut' }, at)
			.to(screens[i + 1], { xPercent: 0, duration: 0.4, ease: 'power2.inOut' }, at)
			.to(step, { opacity: 1, y: 0, duration: 0.2 }, at + 0.2);
	});
	app.to({}, { duration: 0.5 });
	app.fromTo('.phone', { rotationY: -16 }, { rotationY: 10, duration: app.duration() }, 0);

	gsap.from('.phone', {
		rotationX: 38,
		scale: 0.72,
		yPercent: 24,
		ease: 'none',
		scrollTrigger: { trigger: '.app', start: 'top bottom', end: 'top top', scrub: true }
	});

	// Sulle scene scure anche la barra in alto diventa scura.
	for (const trigger of ['.app', '.privacy']) {
		ScrollTrigger.create({
			trigger,
			start: 'top 32px',
			end: 'bottom 32px',
			toggleClass: { targets: root, className: 'dark' }
		});
	}

	// Web: scorrendo in verticale la fila si muove in orizzontale.
	const track = document.querySelector('.track');
	const web = scene('.web').to(track, { x: () => innerWidth - track.scrollWidth });
	// La didascalia scorre un po' più lenta della sua immagine: profondità, senza sbiadire il testo e senza
	// uscire dallo spazio tra due card (32px).
	for (const card of track.children) {
		gsap.from(card.querySelector('.caption'), {
			x: 24,
			ease: 'none',
			scrollTrigger: {
				trigger: card,
				containerAnimation: web,
				start: 'left 85%',
				end: 'left 45%',
				scrub: true
			}
		});
	}

	// Con il tasto Tab si raggiungono anche i link delle card ancora fuori dallo schermo.
	const reveal = ({ target }) => {
		const card = target.closest('article');
		if (!card || !target.matches(':focus-visible')) return;
		const { start, end } = web.scrollTrigger;
		track.parentElement.scrollLeft = 0;
		lenis.scrollTo(
			start + (end - start) * ([...track.children].indexOf(card) / (track.children.length - 1)),
			{
				immediate: true
			}
		);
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
				scrollTrigger: { trigger: next, start: 'top 80%', end: 'top 25%', scrub: true }
			});
		}
	});

	// Qualità: i numeri contano fino al loro valore quando la card arriva; il testo intero resta nella pagina.
	const figures = gsap.utils.toArray('.pile .figure');
	for (const figure of figures) {
		const [number] = figure.textContent.match(/^\d+/) ?? [];
		if (!number) continue;
		const rest = figure.textContent.slice(number.length);
		const count = { value: 0 };
		gsap.to(count, {
			value: Number(number),
			duration: 1.2,
			ease: 'power3.out',
			onUpdate: () => (figure.textContent = Math.round(count.value) + rest),
			scrollTrigger: { trigger: figure, start: 'top 85%', once: true }
		});
		figure.dataset.final = number + rest;
	}

	// Privacy: le quattro promesse entrano una alla volta.
	gsap.from('.panel li', {
		y: 32,
		opacity: 0,
		duration: 0.8,
		ease: 'power3.out',
		stagger: 0.08,
		scrollTrigger: { trigger: '.panel ul', start: 'top 85%', once: true }
	});

	// Demo: il telefono si raddrizza mentre arriva. L'immagine si decodifica subito, non a metà dello scorrimento.
	document
		.querySelector('.get > img')
		.decode()
		.catch(() => {});
	gsap.from('.get > img', {
		rotationX: 24,
		yPercent: 16,
		transformPerspective: 1200,
		ease: 'none',
		scrollTrigger: { trigger: '.get', start: 'top bottom', end: 'center center', scrub: true }
	});

	// In cima la barra non ha ancora il filo sotto.
	ScrollTrigger.create({ start: 8, end: 'max', toggleClass: { targets: root, className: 'moved' } });

	// Sul telefono le schermate dell'app e del sito si sfogliano anche con le dita: strisciando di lato si va alla
	// prossima o alla precedente, toccando il telefono o un'immagine si va avanti. Lo scorrimento resta lo stesso.
	const leafThrough = (area, tappable, trigger, stops) => {
		let from = null;
		const start = ({ touches: [touch] }) => (from = { x: touch.clientX, y: touch.clientY, at: Date.now() });
		const end = ({ changedTouches: [touch], target }) => {
			if (!from || target.closest('a')) return;
			const dx = touch.clientX - from.x;
			const dy = touch.clientY - from.y;
			const swipe = Math.abs(dx) > 40 && Math.abs(dx) > 1.5 * Math.abs(dy);
			const tap = Math.hypot(dx, dy) < 10 && Date.now() - from.at < 400 && target.closest(tappable);
			from = null;
			if (!swipe && !tap) return;
			const { start: top, end: bottom } = trigger();
			const places = stops().map((part) => top + (bottom - top) * part);
			const here = places.reduce(
				(best, place, i) => (Math.abs(place - scrollY) < Math.abs(places[best] - scrollY) ? i : best),
				0
			);
			const next = Math.min(places.length - 1, Math.max(0, here + (swipe && dx > 0 ? -1 : 1)));
			lenis.scrollTo(places[next], { duration: 1 });
		};
		area.addEventListener('touchstart', start, { passive: true });
		area.addEventListener('touchend', end, { passive: true });
		return () => {
			area.removeEventListener('touchstart', start);
			area.removeEventListener('touchend', end);
		};
	};
	// Ogni passo dell'app è fermo per un tratto: ci si posa all'inizio, prima che arrivi il dito.
	const appStops = () => steps.map((_, i) => (i + 0.12) / app.duration());
	const cardStops = () => [...track.children].map((_, i) => i / (track.children.length - 1));
	const gestures = [
		leafThrough(document.querySelector('.app .stage'), '.phone', () => app.scrollTrigger, appStops),
		leafThrough(document.querySelector('.web .stage'), 'img', () => web.scrollTrigger, cardStops)
	];

	// Privacy: da card a schermo intero. Il bordo resta dentro il margine, così non taglia mai le parole.
	gsap.from('.panel', {
		clipPath: 'inset(0px 16px 0px 16px round 40px)',
		ease: 'none',
		scrollTrigger: { trigger: '.privacy', start: 'top 80%', end: 'top top', scrub: true }
	});

	ScrollTrigger.refresh();
	return () => {
		track.removeEventListener('focusin', reveal);
		for (const figure of figures) if (figure.dataset.final) figure.textContent = figure.dataset.final;
		for (const stop of gestures) stop();
		plate.remove();
		touch.remove();
		gsap.ticker.remove(tick);
		lenis.destroy();
		root.classList.remove('motion', 'dark');
	};
});

// Cambiando lingua si resta nello stesso punto della stessa scena.
const sections = [...document.querySelectorAll('main > section')];
const goTo = (section, part) =>
	scrollTo(0, section.getBoundingClientRect().top + scrollY + part * section.offsetHeight);

document.querySelector('.lang').addEventListener('click', ({ target }) => {
	const here = sections.findLast((section) => section.getBoundingClientRect().top <= 1);
	if (!target.matches('a') || !here) return;
	const part = -here.getBoundingClientRect().top / here.offsetHeight;
	sessionStorage.setItem('place', JSON.stringify({ id: here.id, part }));
});

// Le scene hanno cambiato l'altezza della pagina: chi arriva con un'ancora va portato di nuovo al suo posto.
const place = JSON.parse(sessionStorage.getItem('place')) ?? { id: location.hash.slice(1), part: 0 };
sessionStorage.removeItem('place');
const arrival = place.id && sections.find(({ id }) => id === place.id);
if (arrival) {
	goTo(arrival, place.part);
	ScrollTrigger.update();
}

const bug = document.querySelector('.bug');
bug.querySelector('button').addEventListener('click', () => {
	const leave = matchMedia('(prefers-reduced-motion: reduce)').matches
		? null
		: bug.animate(
				{ opacity: [1, 0], transform: ['none', 'translateY(16px)'] },
				{ duration: 200, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
			);
	(leave?.finished ?? Promise.resolve()).then(() => bug.remove());
});

// Come il sito: niente menu del browser con il tasto destro.
document.addEventListener('contextmenu', (event) => event.preventDefault());
