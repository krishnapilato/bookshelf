/**
 * The surface on which you can see the books in your hand: usually one, two while one comes in and the neighbor
 * comes out.
 */
import type { ShelfItem } from '#lib/catalog/shelf.ts';
import { loadBookModel } from './book-model.ts';
import { getEngine, idle, type Engine } from './engine.ts';
import { createHandKit, HandBook, type HandKit } from './hand-book.ts';
import type { BookModels } from './held-book.ts';

/** A step of animation: false when there is nothing left to move. */
type Step = (now: number) => boolean;

/** After the shelf you let pass the fall of the books: warm the frame costs, and there you would see. */
const WARM_AFTER_MS = 2600;

export class HandStage {
	canvas: HTMLCanvasElement | null = null;
	private readonly kit: HandKit;
	private readonly books: HandBook[] = [];
	/** The ones you see, from the farther to the nearest. */
	private shown: HandBook[] = [];
	private readonly steps = new Map<object, Step>();
	private frame = 0;
	private ticking = false;

	constructor(
		private readonly engine: Engine,
		model: Awaited<ReturnType<typeof loadBookModel>>
	) {
		this.kit = createHandKit(engine.renderer, model);
	}

	private free(): HandBook {
		const found = this.books.find(({ busy }) => !busy);
		if (found) return found;
		const book = new HandBook(this.kit);
		this.books.push(book);
		return book;
	}

	/** A book under your finger: you already dress, and when you open it is ready. */
	prepare(item: ShelfItem): void {
		if (this.books.some((book) => book.item?.book.id === item.book.id)) return;
		void this.free().dress(item);
	}

	async borrow(item: ShelfItem): Promise<HandBook> {
		const dressed = this.books.find((book) => !book.busy && book.item?.book.id === item.book.id);
		const book = dressed ?? this.free();
		book.busy = true;
		await book.dress(item);
		this.shown.push(book);
		return book;
	}

	giveBack(book: HandBook): void {
		book.busy = false;
		this.shown = this.shown.filter((other) => other !== book);
		this.draw();
	}

	/** Two frames, one at a time, when there's nothing else to do. */
	async warm(): Promise<void> {
		while (this.books.length < 2) {
			await idle();
			const book = new HandBook(this.kit);
			this.books.push(book);
			await book.warm();
		}
	}

	run(owner: object, step: Step): void {
		this.steps.set(owner, step);
		if (!this.frame && !this.ticking) this.frame = requestAnimationFrame(this.tick);
	}

	halt(owner: object): void {
		this.steps.delete(owner);
	}

	private readonly tick = (now: number): void => {
		this.frame = 0;
		this.ticking = true;
		for (const [owner, step] of [...this.steps]) {
			// One step can end and start another one: it takes away only if it is still him.
			if (!step(now) && this.steps.get(owner) === step) this.steps.delete(owner);
		}
		this.ticking = false;
		this.draw();
		if (this.steps.size > 0) this.frame = requestAnimationFrame(this.tick);
	};

	/** During a frame, everyone expects to move. */
	draw(): void {
		if (this.ticking || !this.canvas) return;
		this.engine.drawScenes(this.canvas, this.shown);
	}
}

let stage: Promise<HandStage> | null = null;

export function getHandStage(models: BookModels): Promise<HandStage> {
	stage ??= Promise.all([getEngine(models.shelf), loadBookModel(models.hand)]).then(
		([engine, model]) => new HandStage(engine, model)
	);
	stage.catch(() => {
		stage = null;
	});
	return stage;
}

/** See a book before you fly; if your hand is not yet ready, it will fly. */
export async function prepareBook(models: BookModels, item: ShelfItem): Promise<void> {
	try {
		(await getHandStage(models)).prepare(item);
	} catch {
		// The flight will try again, and he will tell him what's wrong.
	}
}

/** Download in advance what you need on the first flight. If you do not arrive, you will notice the flight. */
export async function prepareHand(models: BookModels): Promise<void> {
	try {
		const ready = await getHandStage(models);
		await new Promise((done) => setTimeout(done, WARM_AFTER_MS));
		await ready.warm();
	} catch {
		// The flight will try again, and he will tell him what's wrong.
	}
}
