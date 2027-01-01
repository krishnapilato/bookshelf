/**
 * A single offscreen WebGL context draws the shelf, view transitions and the held book.
 * All three surfaces reuse the same models, shaders and spine textures.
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
import { drawPageEdges, loadBinding } from './spine-label.ts';

/**
 * Position and dimensions in canvas pixels, forward tilt from 0 to 1, and angles in radians.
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

/** Shelf floor position and shadow strength, from 0 to 1. */
export interface Stage {
	floor: number;
	ground: number;
	/** 3D shelf opacity. Leave unset when the page draws the shelf. */
	plank?: number;
	eyeHeight?: number;
}

/** A scene and its camera. */
export interface Shot {
	scene: THREE.Scene;
	camera: THREE.PerspectiveCamera;
}

export interface Engine {
	renderer: THREE.WebGLRenderer;
	/**
	 * Draw the books onto the destination canvas. Return true while spine textures are pending.
	 */
	drawBooks: (surface: HTMLCanvasElement, placements: readonly Placement[], stage: Stage) => boolean;
	/** Composite scenes in order onto the destination canvas. */
	drawScenes: (surface: HTMLCanvasElement, scenes: readonly Shot[]) => void;
	/** Prepare spine textures across animation frames. */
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
		// Shader diagnostics can block rendering. Enable them only in development.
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
	 * Grow the buffer only when needed to avoid reallocating it on every surface change.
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
		// Clear depth between scenes so each one draws over the previous color buffer.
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

/** Initialize the shared engine on demand and allow retry after a load failure. */
export function getEngine(modelUrl: string): Promise<Engine> {
	engine ??= Promise.all([loadBookModel(modelUrl), loadWood(8), loadBinding()]).then(
		([model, wood]) => new SharedEngine(model, wood)
	);
	engine.catch(() => {
		engine = null;
	});
	return engine;
}

/** Yield until the browser is idle, with a timer fallback. */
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
 * Prepare spine textures in idle batches. Cancel the remaining work when the caller leaves.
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
