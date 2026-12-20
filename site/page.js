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

	// Apertura: il volo di un libro, preso fotogramma per fotogramma dallo scaffale 3D vero.
	const small = innerWidth < 860;
	const folder = small ? 'flight-small' : 'flight';
	const last = small ? 49 : 99;
	const frames = [];
	const flight = { frame: 0 };
	const canvas = document.querySelector('.shelf canvas');
	const pen = canvas.getContext('2d');
	const draw = () => {
		let i = Math.round(flight.frame);
		while (i > 0 && !frames[i]) i--;
		if (i > 0) pen.drawImage(frames[i], 0, 0, canvas.width, canvas.height);
		else pen.clearRect(0, 0, canvas.width, canvas.height);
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
			() => {},
		);
	}
	const hero = document.querySelector('.hero');
	gsap
		.timeline({
			defaults: { ease: 'none' },
			scrollTrigger: {
				trigger: hero,
				start: 'top top',
				// L'ultimo schermo serve alla scena dell'app, che sale e copre lo scaffale.
				end: () => `+=${hero.offsetHeight - 2 * innerHeight}`,
				scrub: true,
				invalidateOnRefresh: true,
			},
		})
		.to('.opening', { y: -120, autoAlpha: 0, duration: 0.14 }, 0)
		.fromTo(
			'.shelf',
			{ yPercent: 100 * parseFloat(getComputedStyle(hero).getPropertyValue('--drop')) },
			{ yPercent: 0, duration: 0.2 },
			0,
		)
		.to(flight, { frame: last, duration: 0.92, onUpdate: draw }, 0.04);
	gsap.from('.opening > *', { y: 48, opacity: 0, duration: 1.1, stagger: 0.12, ease: 'power3.out' });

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
	app.fromTo('.phone', { rotationY: -16 }, { rotationY: 10, duration: app.duration() }, 0);
	gsap.from('.phone', {
		rotationX: 38,
		scale: 0.72,
		yPercent: 24,
		ease: 'none',
		scrollTrigger: { trigger: '.app', start: 'top bottom', end: 'top top', scrub: true },
	});

	// Sulle scene scure anche la barra in alto diventa scura.
	for (const trigger of ['.app', '.privacy']) {
		ScrollTrigger.create({
			trigger,
			start: 'top 32px',
			end: 'bottom 32px',
			onToggle: ({ isActive }) => {
				root.classList.toggle('dark', isActive);
				root.classList.toggle('navy', isActive && trigger === '.privacy');
			},
		});
	}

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
		scrollTrigger: { trigger: '.privacy', start: 'top 30%', end: 'top top', scrub: true },
	});

	ScrollTrigger.refresh();
	return () => {
		track.removeEventListener('focusin', reveal);
		gsap.ticker.remove(tick);
		lenis.destroy();
		root.classList.remove('motion', 'dark', 'navy');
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
const arrival = sections.find(({ id }) => id === place.id);
if (arrival) {
	goTo(arrival, place.part);
	ScrollTrigger.update();
}

const bug = document.querySelector('.bug');
bug.querySelector('button').addEventListener('click', () => bug.remove());

// Come il sito: niente menu del browser con il tasto destro.
document.addEventListener('contextmenu', (event) => event.preventDefault());
