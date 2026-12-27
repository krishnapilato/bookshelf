/**
 * Dallo scaffale all'elenco e ritorno: ogni libro esce dal suo posto, vola con il suo peso e arriva nell'altro.
 *
 *   1. stacco   — le righe si chiudono verso il dorso (o i libri si sporgono), uno dopo l'altro;
 *   2. cambio   — la pagina passa all'altra vista, che nasce vuota;
 *   3. arrivo   — i libri volano: nell'elenco la riga si apre da dietro il dorso appena arriva, sullo scaffale
 *                 ognuno cade per l'ultimo centimetro;
 *   4. passaggio di mano — i libri 3D lasciano il posto a quelli della pagina, identici.
 */
import type { ShelfItem } from '#lib/catalog/shelf.ts';
import { matchingEyeHeight } from '#lib/shelf3d/book-model.ts';
import { BOOK_HEIGHT_M, plankSide } from '#lib/shelf3d/measures.ts';
import { getEngine, type Engine, type Stage as EngineStage } from '#lib/shelf3d/engine.ts';
import { motionFor, thicknessOf } from '#lib/shelf3d/motion.ts';
import {
	contactOf,
	durationOf,
	easeInOut,
	mix,
	poseAt,
	shelfDelays,
	listDelays,
	PULL_MS
} from './flight-path.ts';
import { closeRow, openRow } from './list-rows.ts';
import { allRows, anySpine, plank, rowOf, scrollerOf, shelf, shelfDrawing, spineOf } from './shelf-dom.ts';
import { near, poseOf, travellers, type Traveller } from './travellers.ts';

type View = 'shelf' | 'list';
type ShelfStage = Required<Omit<EngineStage, 'plank'>>;

/** Il volo dei libri da una vista all'altra. Lo guida routes/+page.svelte: lift, cambio di pagina, land, release. */
export interface ViewFlight {
	/** I libri si staccano dalla vista di partenza. */
	lift: () => Promise<void>;
	/** La vista d'arrivo è nella pagina, vuota: i libri ci volano dentro. */
	land: () => Promise<void>;
	/** La vista d'arrivo si disegna da sola: il palcoscenico sparisce. */
	release: () => Promise<void>;
	/** Qualcosa è andato storto: tutto torna com'era, subito. */
	abort: () => void;
}

const LIFT_MS = 320;
const LIFT_STEP_MS = 20;
/** Con tanti libri il passo si accorcia: la partenza dura sempre al massimo così. */
const MAX_LIFT_STAGGER_MS = 175;

/** Vista quasi frontale: nell'elenco il dorso è piatto. */
const LIST_EYE = 90;

/** Le due immagini sono identiche: basta un velo, per non vedere il cambio. */
const HANDOVER_MS = 155;

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

function shelfStage(): ShelfStage {
	const bounds = shelf()?.getBoundingClientRect();
	// La base dei libri, non il ripiano: lui sta ancora entrando, loro sono già al posto che avranno.
	const spine = anySpine()?.getBoundingClientRect();
	const edge = parseFloat(getComputedStyle(shelf() ?? document.body).getPropertyValue('--plank-edge')) || 0;
	const view = bounds && { top: bounds.top, height: bounds.height - edge };
	return {
		floor: spine?.bottom ?? window.innerHeight,
		ground: 1,
		eyeHeight: view ? matchingEyeHeight(view, { top: 0, height: window.innerHeight }) : LIST_EYE
	};
}

/** Il ripiano se ne va quando la pagina lo ha già tolto: resta una copia, che svanisce. */
function farewellPlank(hidden: HTMLElement[]): ((delay?: number) => void) | null {
	const original = plank();
	if (!original) return null;
	const rect = original.getBoundingClientRect();
	const copy = original.cloneNode(true) as HTMLElement;
	copy.inert = true;
	copy.removeAttribute('data-part');
	// La copia di un disegno nasce vuota.
	const drawn = original.querySelector('canvas');
	const image = copy.querySelector('canvas');
	if (drawn && image) {
		const bounds = drawn.getBoundingClientRect();
		Object.assign(image.style, {
			height: String(bounds.height) + 'px',
			top: String(bounds.top - rect.top) + 'px',
			bottom: 'auto',
			transition: 'none'
		});
		image.getContext('2d')?.drawImage(drawn, 0, 0);
	}
	// Stili suoi: quelli del componente vincerebbero su una classe, e la copia finirebbe in fondo alla pagina.
	Object.assign(copy.style, {
		position: 'fixed',
		zIndex: '4',
		margin: '0',
		pointerEvents: 'none',
		left: `${String(rect.left)}px`,
		top: `${String(rect.top)}px`,
		width: `${String(rect.width)}px`
	});
	document.body.append(copy);
	original.style.visibility = 'hidden';
	hidden.push(original);
	return (delay = 0) => {
		void copy
			.animate([{ opacity: 1 }, { opacity: 0 }], {
				delay,
				duration: 520,
				easing: 'ease-in-out',
				fill: 'forwards'
			})
			.finished.finally(() => {
				copy.remove();
			});
	};
}

/** I dorsi senza riga visibile si ritirano in profondità, ciascuno sul proprio asse. */
function tucked(pose: Traveller['pose']): Traveller['pose'] {
	return { ...pose, height: 1, thickness: 0.2, z: -65, tilt: 0 };
}

/** Tiene i libri mentre passano: dove sono, cosa è nascosto sotto, quando hanno finito. */
class Stage implements ViewFlight {
	private frame = 0;
	private readonly began = performance.now();
	private stage: ShelfStage;
	private target: ShelfStage;
	private stageStart = Infinity;
	private finish: (() => void) | undefined;
	private leavePlank: ((delay?: number) => void) | null = null;
	/** Ciò che è nascosto mentre lo disegna il palcoscenico: alla fine torna visibile. */
	private hidden: HTMLElement[] = [];
	private readonly reveals = new Map<Traveller, HTMLElement>();

	constructor(
		private readonly canvas: HTMLCanvasElement,
		private readonly engine: Engine,
		private readonly books: Traveller[],
		private readonly from: View
	) {
		this.stage =
			from === 'shelf' ? shelfStage() : { floor: window.innerHeight, ground: 0, eyeHeight: LIST_EYE };
		this.target = this.stage;
		// Il primo fotogramma combacia con la pagina: solo dopo si nasconde quello che c'era sotto.
		this.render(this.began);
		this.cutLikeShelf();
		canvas.style.visibility = 'visible';
		this.hideSource();
	}

	/**
	 * Ai lati il palcoscenico finisce dove finisce lo scaffale, per tutto il volo: un libro non si vede mai dove, finito il
	 * volo, non ci sarebbe. I libri nell'elenco stanno al centro e non se ne accorgono.
	 */
	private cutLikeShelf(): void {
		const bounds = shelf()?.getBoundingClientRect();
		if (!bounds) return;
		const side = bounds.left + plankSide(bounds.width);
		this.canvas.style.setProperty('--cut', `${String(side)}px`);
	}

	private hideSource(): void {
		this.hidden =
			this.from === 'shelf' ? shelfDrawing() : this.books.flatMap(({ item }) => spineOf(item.book.id) ?? []);
		for (const element of this.hidden) element.style.visibility = 'hidden';
		if (this.from === 'shelf') {
			// I dorsi hanno una visibilità loro, che vince su quella della fila.
			for (const { item } of this.books) {
				const spine = spineOf(item.book.id);
				if (spine) this.hidden.push(spine);
			}
			for (const element of this.hidden) element.style.visibility = 'hidden';
		}
	}

	/** Ombre e punto di vista passano dalla vista di partenza a quella d'arrivo. */
	private currentStage(now: number): ShelfStage {
		const t = easeInOut((now - this.stageStart) / 880);
		return {
			floor: this.target.ground > 0 ? this.target.floor : this.stage.floor,
			ground: mix(this.stage.ground, this.target.ground, t),
			eyeHeight: mix(this.stage.eyeHeight, this.target.eyeHeight, t)
		};
	}

	private render(now: number): void {
		this.engine.drawBooks(
			this.canvas,
			this.books.flatMap(({ item, pose, flight }) =>
				flight?.landed && this.from === 'shelf' ? [] : [{ item, pose }]
			),
			this.currentStage(now)
		);
	}

	/** Ridisegna a ogni fotogramma finché `update` dice che c'è ancora movimento. */
	private loop(update: (now: number) => boolean): Promise<void> {
		cancelAnimationFrame(this.frame);
		this.finish?.();
		return new Promise((done) => {
			this.finish = done;
			const tick = (now: number) => {
				const going = update(now);
				this.render(now);
				if (going) {
					this.frame = requestAnimationFrame(tick);
					return;
				}
				this.finish = undefined;
				done();
			};
			this.frame = requestAnimationFrame(tick);
		});
	}

	lift(): Promise<void> {
		if (this.from === 'shelf') {
			this.leavePlank = farewellPlank(this.hidden);
			return Promise.resolve();
		}
		const start = performance.now();
		const leaving = this.books.filter((book) => book.near);
		const order = new Map(leaving.map((book, index) => [book, index]));
		const step = Math.min(LIFT_STEP_MS, MAX_LIFT_STAGGER_MS / leaving.length);
		const closing = new Set<HTMLElement>();
		for (const [book, index] of order) {
			const row = rowOf(book.item.book.id);
			if (row) {
				closing.add(row);
				closeRow(row, index * step);
			}
		}
		for (const row of allRows()) {
			if (!closing.has(row)) {
				this.hidden.push(row);
				row.style.visibility = 'hidden';
			}
		}
		const total = LIFT_MS + Math.max(0, leaving.length - 1) * step;

		return this.loop((now) => {
			for (const book of this.books) {
				const delay = (order.get(book) ?? 0) * step;
				const t = easeInOut((now - start - delay) / LIFT_MS);
				const { home } = book;
				book.pose = {
					...home,
					y: home.y - home.height * 0.03 * t,
					z: home.z + 10 * t,
					tilt: t * 0.36
				};
			}
			return now - start < total;
		});
	}

	land(): Promise<void> {
		const to: View = this.from === 'shelf' ? 'list' : 'shelf';
		this.scrollToFirst(to);
		this.cutLikeShelf();
		this.target = to === 'shelf' ? shelfStage() : { ...this.stage, ground: 0, eyeHeight: LIST_EYE };
		this.stageStart = performance.now();
		const height = Math.max(
			...this.books.map(({ home }) => home.height),
			anySpine()?.getBoundingClientRect().height ?? 0
		);
		const scale = height / BOOK_HEIGHT_M;
		const lastStart = this.schedule(to, scale);
		this.leavePlank?.(lastStart + PULL_MS / 2);
		this.leavePlank = null;
		return this.loop((now) => {
			let going = false;
			for (const book of this.books) {
				const { flight } = book;
				if (!flight || flight.landed) continue;
				const ms = now - flight.start;
				going = true;
				if (ms < 0) continue;
				const row = this.reveals.get(book);
				if (row && ms >= contactOf(flight)) {
					openRow(row);
					this.reveals.delete(book);
				}
				book.pose = poseAt(flight, ms, scale);
				if (ms >= durationOf(flight)) {
					flight.landed = true;
					book.pose = flight.to;
					const spine = to === 'list' ? spineOf(book.item.book.id) : null;
					if (spine) spine.style.visibility = '';
				}
			}
			return going;
		});
	}

	/** I libri partono nell'ordine in cui si leggono; quelli che arrivano fuori vista non si aspettano. */
	private schedule(to: View, scale: number): number {
		const now = performance.now();
		const arriving = this.books.flatMap((book) => {
			const spine = spineOf(book.item.book.id);
			if (!spine) return [];
			const target = poseOf(spine, book.item.spine.shelfOffset);
			const arrives = near(spine, target);
			return arrives || book.near ? [{ book, spine, target, arrives }] : [];
		});
		const delays =
			to === 'shelf'
				? shelfDelays(
						arriving.map(({ target }) => target.x),
						window.innerWidth
					)
				: listDelays(arriving.map(({ arrives }) => arrives));
		for (const [index, { book, spine, target, arrives }] of arriving.entries()) {
			const end = to === 'list' && !arrives ? tucked(book.home) : target;
			if (to === 'shelf' && !book.visible) book.pose = tucked(target);
			const distance = Math.hypot(end.x - book.pose.x, end.y - book.pose.y) / scale;
			const motion = motionFor(thicknessOf(book.item.spine), distance, to === 'shelf');
			const start = now + (delays[index] ?? 0);
			book.flight = { from: book.pose, to: end, motion, shelf: to === 'shelf', start, landed: false };
			if (to === 'list' && arrives) {
				spine.style.visibility = 'hidden';
				const row = rowOf(book.item.book.id);
				if (row) this.reveals.set(book, row);
			}
		}
		return delays.at(-1) ?? 0;
	}

	/** L'altra vista riparte dal primo libro che si vedeva, non dall'inizio. */
	private scrollToFirst(to: View): void {
		const id = this.books.find(({ visible }) => visible)?.item.book.id;
		const spine = id ? spineOf(id) : null;
		const scroller = spine && scrollerOf(spine);
		if (!spine || !scroller) return;
		const view = scroller.getBoundingClientRect();
		const row = id ? rowOf(id) : null;
		const element = to === 'list' ? (row ?? spine) : spine;
		const rect = element.getBoundingClientRect();
		if (to === 'list') scroller.scrollTop += rect.top - view.top - 4;
		else scroller.scrollLeft += rect.left - view.left - 24;
	}

	async release(): Promise<void> {
		for (const row of allRows()) row.style.visibility = '';
		await this.canvas.animate([{ opacity: 1 }, { opacity: 0 }], { duration: HANDOVER_MS, fill: 'forwards' })
			.finished;
		this.abort();
	}

	abort(): void {
		cancelAnimationFrame(this.frame);
		this.reveals.clear();
		this.finish?.();
		this.leavePlank?.();
		for (const element of this.hidden) element.style.visibility = '';
		for (const name of ['visibility', '--cut']) this.canvas.style.removeProperty(name);
		for (const animation of this.canvas.getAnimations()) animation.cancel();
	}
}

/** Quanto si aspetta, al massimo, che il palcoscenico sia pronto: oltre, il cambio avviene senza volo. */
const PREPARE_MS = 850;

export async function startViewSwitch(
	canvas: HTMLCanvasElement,
	modelUrl: string,
	items: readonly ShelfItem[],
	from: View
): Promise<ViewFlight | null> {
	const books = travellers(items);
	if (books.length === 0) return null;
	const engine = await Promise.race([
		getEngine(modelUrl).then(async (ready) => {
			await ready.warm(books.map(({ item }) => item));
			return ready;
		}),
		wait(PREPARE_MS).then(() => null)
	]);
	return engine ? new Stage(canvas, engine, books, from) : null;
}
