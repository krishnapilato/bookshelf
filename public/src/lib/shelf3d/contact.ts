/**
 * The narrow shadow where a book touches the table: without, it would seem rested on nothing. One by book, all
 * in a drawing; if the book rises, it tightens and disappears.
 */
import * as THREE from 'three';
import type { Placement } from './engine.ts';
import { plankSide } from './measures.ts';

/** How much is protruding in front of the book, and from how high you no longer see (pixel). */
const REACH = 38;
const FADES_AT = 46;
const DARK = 0.8;
/** the book spine is round: it leans from time to time, in book heights, and the shadow begins from below. */
const BULGE = 0.011;

function gradient(): THREE.CanvasTexture {
	const canvas = document.createElement('canvas');
	canvas.width = 4;
	canvas.height = 32;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		for (let y = 0; y < 32; y++) {
			ctx.fillStyle = `rgb(0 0 0 / ${String((y / 31) ** 1.9)})`;
			ctx.fillRect(0, 31 - y, 4, 1);
		}
	}
	return new THREE.CanvasTexture(canvas);
}

export class Contact {
	private readonly mesh: THREE.InstancedMesh;
	private readonly at = new THREE.Object3D();

	constructor(scene: THREE.Scene, capacity: number) {
		// The dark side is the one towards the book.
		const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
		const material = new THREE.MeshBasicMaterial({
			map: gradient(),
			color: 0x24160a,
			opacity: DARK,
			transparent: true,
			depthWrite: false
		});
		this.mesh = new THREE.InstancedMesh(plane, material, capacity);
		this.mesh.frustumCulled = false;
		this.mesh.renderOrder = 1;
		scene.add(this.mesh);
	}

	place(
		placements: readonly Placement[],
		width: number,
		height: number,
		floor: number,
		visible: boolean
	): void {
		let count = 0;
		/** Beyond the table there's nothing to do with shadows. */
		const edge = width / 2 - plankSide(width);
		this.mesh.visible = visible;
		for (const { pose } of visible ? placements : []) {
			const above = floor - (pose.y + pose.height / 2);
			const near = 1 - Math.min(1, Math.max(0, above) / FADES_AT);
			const left = Math.max(-edge, pose.x - width / 2 - pose.thickness / 2);
			const right = Math.min(edge, pose.x - width / 2 + pose.thickness / 2);
			if (near <= 0 || right <= left || count >= this.mesh.instanceMatrix.count) continue;
			this.at.position.set((left + right) / 2, height / 2 - floor + 0.4, pose.z + pose.height * BULGE);
			this.at.scale.set(right - left, 1, REACH * near);
			this.at.updateMatrix();
			this.mesh.setMatrixAt(count++, this.at.matrix);
		}
		this.mesh.count = count;
		this.mesh.instanceMatrix.needsUpdate = true;
	}
}
