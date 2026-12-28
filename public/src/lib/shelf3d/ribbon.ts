/** The bookmark tape: the chain of strand.ts dressed in satin. */
import * as THREE from 'three';
import { STRAND_POINTS, Strand } from './strand.ts';

/** From where it comes out, in the space of the model: the foot of the block of the pages, towards the cut. */
const FOOT = new THREE.Vector3(-0.006, 0.02, -0.4);
/** Long and wide as, in book heights. */
const LENGTH = 0.2;
const HALF_WIDTH = 0.0135;
/** The tip is cut off. */
const CUT = 0.6;

export class Ribbon {
	readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
	private readonly strand = new Strand();
	private readonly anchor = new THREE.Vector3();
	private readonly along = new THREE.Vector3();

	constructor() {
		const material = new THREE.MeshStandardMaterial({ roughness: 0.42, side: THREE.DoubleSide });
		this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, STRAND_POINTS - 1), material);
		this.mesh.castShadow = true;
		this.mesh.frustumCulled = false;
	}

	dress(color: THREE.Color): void {
		this.mesh.material.color.copy(color);
		this.strand.reset();
	}

	/** `out`: what came out, from 0 (in the middle of the other books) to 1 (in the hand). */
	hang(root: THREE.Object3D, height: number, out: number, ms: number): boolean {
		this.mesh.visible = out > 0.02;
		if (!this.mesh.visible) {
			this.strand.reset();
			return false;
		}
		root.updateWorldMatrix(true, false);
		root.localToWorld(this.anchor.copy(FOOT));
		// Largo along the depth of the book: it turns with him.
		this.along
			.set(0, 0, 1)
			.transformDirection(root.matrixWorld)
			.multiplyScalar(HALF_WIDTH * height);
		const swinging = this.strand.step(this.anchor, LENGTH * height * out, height, ms);
		this.sew();
		return swinging;
	}

	private sew(): void {
		const position = this.mesh.geometry.getAttribute('position');
		const { x, y, z } = this.along;
		const { points } = this.strand;
		for (const [i, point] of points.entries()) {
			const before = points[i - 1];
			const tip = i === STRAND_POINTS - 1 && before ? point.y - before.y : 0;
			position.setXYZ(i * 2, point.x - x, point.y - y, point.z - z);
			position.setXYZ(i * 2 + 1, point.x + x, point.y + y + -tip * CUT, point.z + z);
		}
		position.needsUpdate = true;
		this.mesh.geometry.computeVertexNormals();
	}
}
