/**
 * A shared WebGL context renders offscreen and copies the resulting frame to
 * multiple surfaces (the shelf, the stage of the flight, the book in hand). Models, programs and printed doses
 * share: moving from one surface to another does not recreate anything, so it does not wait.
 */
import * as THREE from 'three';
import type { ShelfItem } from '#lib/catalog/shelf.ts';
import {
	addLights,
	alignCamera,
	createRenderer,
	createShadowRoom,
	fitShadows,
	loadBookModel,
	placeLights
} from './book-model.ts';
import { Contact } from './contact.ts';
import { loadWood, Plank, type Wood } from './plank.ts';
import { CAPACITY, ShelfBooks } from './shelf-books.ts';
import { drawPageEdges } from './spine-label.ts';

/**
 * Where and how a book stands: center in pixels of the surface, `tilt` towards who looks (0–1), angles in
 * radians.
 */
export interface BookPose {
	x: number;
	y: number;
	z: number;
	thickness: number;
	height: number;
	tilt: number;
	roll: number;
	yaw: number;
}

export interface Placement {
	item: ShelfItem;
	pose: BookPose;
}

/** The shelf: at what height of the surface, and how much its shadows can be seen (0–1). */
export interface Stage {
	floor: number;
	ground: number;
	/** Even the table, how much you see (0–1): otherwise it draws the page. */
	plank?: number;
	eyeHeight?: number;
}

/** A scene and where you look at it. */
export interface Shot {
	scene: THREE.Scene;
	camera: THREE.PerspectiveCamera;
}

export interface Engine {
	renderer: THREE.WebGLRenderer;
	/**
	 * Draw the books in their poses and copy the image on the surface. True if some backs are still to be
	 * printed.
	 */
	drawBooks: (surface: HTMLCanvasElement, placements: readonly Placement[], stage: Stage) => boolean;
	/** Draw more scenes on the other (books in hand) and copy the image on the surface. */
	drawScenes: (surface: HTMLCanvasElement, scenes: readonly Shot[]) => void;
	/** Print the book spines before they serve, a little by frame. */
	warm: (items: readonly ShelfItem[]) => Promise<void>;
}

export const nextFrame = (): Promise<number> => new Promise((done) => requestAnimationFrame(done));

class SharedEngine implements Engine {
	readonly renderer: THREE.WebGLRenderer;
	private readonly source: HTMLCanvasElement;
	readonly scene = new THREE.Scene();
	readonly camera = new THREE.PerspectiveCamera();
	private readonly lights: THREE.DirectionalLight[];
	private readonly shadows;
	private readonly books: ShelfBooks;
	private readonly plank: Plank;
	private readonly contact: Contact;
	private compiled: Promise<unknown> | null = null;
	private buffer = { width: 0, height: 0 };

	constructor(model: THREE.Group, wood: Wood) {
		this.source = document.createElement('canvas');
		this.renderer = createRenderer(this.source);
		this.renderer.setScissorTest(true);
		this.renderer.autoClear = false;
		// Ask the graphics card if a program has errors makes it wait: you ask only in development.
		this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
		this.lights = addLights(this.scene);
		this.shadows = createShadowRoom(this.scene);
		this.plank = new Plank(wood);
		this.scene.add(this.plank.mesh);
		this.contact = new Contact(this.scene, CAPACITY);
		const edges = new THREE.CanvasTexture(drawPageEdges());
		edges.colorSpace = THREE.SRGBColorSpace;
		const anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
		edges.anisotropy = anisotropy;
		this.books = new ShelfBooks(this.scene, this.renderer, model, edges, anisotropy);
	}

	async warm(items: readonly ShelfItem[]): Promise<void> {
		while (this.books.printSome(items)) await nextFrame();
		this.compiled ??= this.renderer.compileAsync(this.scene, this.camera);
		await this.compiled;
	}

	/**
	 * The design grows as far as it serves and never shrinks: re-allocating it to every surface change would
	 * cost.
	 */
	private fit(width: number, height: number): void {
		if (width > this.buffer.width || height > this.buffer.height) {
			this.buffer = {
				width: Math.max(width, this.buffer.width, window.innerWidth),
				height: Math.max(height, this.buffer.height, window.innerHeight)
			};
			this.renderer.setSize(this.buffer.width, this.buffer.height, false);
		}
		this.renderer.setViewport(0, 0, width, height);
		this.renderer.setScissor(0, 0, width, height);
	}

	drawScenes(surface: HTMLCanvasElement, scenes: readonly Shot[]): void {
		const { clientWidth: width, clientHeight: height } = surface;
		const ctx = surface.getContext('2d');
		if (!ctx || width === 0 || height === 0) return;
		this.fit(width, height);
		this.renderer.clear();
		// Every scene in front of the preceding scenes: between one and the other only the depth is cleared.
		for (const { scene, camera } of scenes) {
			this.renderer.clearDepth();
			this.renderer.render(scene, camera);
		}
		const ratio = this.renderer.getPixelRatio();
		const across = Math.floor(width * ratio);
		const down = Math.floor(height * ratio);
		if (surface.width !== across) surface.width = across;
		if (surface.height !== down) surface.height = down;
		ctx.globalCompositeOperation = 'copy';
		ctx.drawImage(this.source, 0, this.source.height - down, across, down, 0, 0, across, down);
	}

	drawBooks(surface: HTMLCanvasElement, placements: readonly Placement[], stage: Stage): boolean {
		const { clientWidth: width, clientHeight: height } = surface;
		const unprinted = this.books.place(placements, width, height);
		alignCamera(this.camera, width, height, stage.eyeHeight);
		fitShadows(this.lights, width, height);
		const floor = height / 2 - stage.floor;
		this.shadows.place(floor, width, height);
		this.shadows.setStrength(stage.ground, stage.plank === undefined);
		this.plank.place(floor, width, stage.plank ?? 0);
		this.contact.place(placements, width, height, stage.floor, stage.plank !== undefined);
		placeLights(this.lights, floor);
		this.drawScenes(surface, [this]);
		return unprinted;
	}
}

let engine: Promise<Engine> | null = null;

/** The engine: turns on at the first request and remains on. If you do not turn on, the request after retry. */
export function getEngine(modelUrl: string): Promise<Engine> {
	engine ??= Promise.all([loadBookModel(modelUrl), loadWood(8)]).then(
		([model, wood]) => new SharedEngine(model, wood)
	);
	engine.catch(() => {
		engine = null;
	});
	return engine;
}

/** A free moment: Safari does not have requestIdleCallback, it takes a moment to wait. */
export const idle = (): Promise<void> =>
	new Promise((done) => {
		if ('requestIdleCallback' in window) {
			requestIdleCallback(
				() => {
					done();
				},
				{ timeout: 1500 }
			);
		} else setTimeout(done, 60);
	});

/**
 * He prepares the books in free times, who leaves before it is finished prepares for himself those who are
 * missing.
 */
export function warmWhenIdle(modelUrl: string, items: readonly ShelfItem[]): () => void {
	const work = { stopped: false };
	void (async () => {
		await idle();
		const ready = await getEngine(modelUrl);
		for (let from = 0; from < items.length; from += 3) {
			await idle();
			if (work.stopped) return;
			await ready.warm(items.slice(from, from + 3));
		}
	})().catch(() => undefined);
	return () => {
		work.stopped = true;
	};
}
