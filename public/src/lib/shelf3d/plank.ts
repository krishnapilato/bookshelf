/**
 * The oak shelf modeled in Blender (blender/plank.py), lettering included. Here it is only shortened to the
 * view: the model is longer than any screen.
 */
import * as THREE from 'three';
import { loadModel } from './book-model.ts';
import oak from './wood/oak.webp?url';
import relief from './wood/oak-relief.webp?url';
import board from './wood/plank.glb?url';

/** How long the wood image is and where the front edge stands (blender/plank.py), in scene pixels. */
const IMAGE_LENGTH = 1716;
const FRONT = 62;
/** Seen from the reader, the front edge is closer and so wider: this keeps the whole board in view. */
const FRONT_SCALE = 1800 / (1800 - FRONT);
const MARGIN = 6;
/** Vertex color is divided by this, so the lit rim of the cuts can outshine the board. */
const BRIGHTEST = 1.4;
/** The carved lettering with some wood around it. On a narrower board it tightens a little. */
const LETTERING = 316;

export interface Wood {
	map: THREE.Texture;
	relief: THREE.Texture;
	board: THREE.BufferGeometry;
}

export async function loadWood(anisotropy: number): Promise<Wood> {
	const loader = new THREE.TextureLoader();
	const [map, bumps, model] = await Promise.all([
		loader.loadAsync(oak),
		loader.loadAsync(relief),
		loadModel(board)
	]);
	map.colorSpace = THREE.SRGBColorSpace;
	for (const texture of [map, bumps]) {
		texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
		texture.anisotropy = anisotropy;
	}
	const mesh = model.getObjectByProperty('isMesh', true) as THREE.Mesh;
	return { map, relief: bumps, board: mesh.geometry };
}

export class Plank {
	readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
	/** Where the points of the model stand along the board, and their light, before shortening it. */
	private readonly along: THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
	private readonly light: THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
	private width = 0;

	constructor({ map, relief: bumps, board: geometry }: Wood) {
		this.along = geometry.getAttribute('position').clone();
		this.light = geometry.getAttribute('color').clone();
		const material = new THREE.MeshStandardMaterial({
			color: new THREE.Color().setScalar(BRIGHTEST),
			map,
			bumpMap: bumps,
			bumpScale: 2.2,
			roughnessMap: bumps,
			roughness: 0.92,
			vertexColors: true,
			transparent: true
		});
		this.mesh = new THREE.Mesh(geometry, material);
		this.mesh.receiveShadow = true;
		this.mesh.castShadow = true;
		this.mesh.frustumCulled = false;
	}

	/** `floor`: where the books rest; `view`: how wide the view is. */
	place(floor: number, view: number, strength: number): void {
		this.mesh.visible = strength > 0;
		this.mesh.material.opacity = strength;
		this.mesh.position.y = floor;
		if (view !== this.width) this.shorten((view - MARGIN * 2) / FRONT_SCALE);
		this.width = view;
	}

	/** What is beyond the two ends folds onto them. */
	private shorten(width: number): void {
		const { geometry } = this.mesh;
		const position = geometry.getAttribute('position');
		const uv = geometry.getAttribute('uv');
		const color = geometry.getAttribute('color');
		const tight = Math.min(1, width / LETTERING);
		for (let i = 0; i < position.count; i++) {
			const x = THREE.MathUtils.clamp(this.along.getX(i) * tight, -width / 2, width / 2);
			position.setX(i, x);
			uv.setX(i, x / IMAGE_LENGTH + 0.5);
			// The sides get less light than the middle.
			const side = 1 - 0.17 * ((2 * x) / width) ** 2;
			color.setXYZ(i, this.light.getX(i) * side, this.light.getY(i) * side, this.light.getZ(i) * side);
		}
		for (const attribute of [position, uv, color]) attribute.needsUpdate = true;
	}
}
