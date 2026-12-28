/** A sheet of paper: two printed faces, a curved shape, and the shadow of the nearby sheets. */
import * as THREE from 'three';
import { curled, sheetShape, wedgeLight, type Hinge } from './reading.ts';

const STEPS = 40;
const ROWS = 18;
const JOINT_STEPS = 10;
/** How much design takes the tape, which is tight. */
const JOINT_SHARE = 0.12;
/** The paper reflects light from all sides: even where it is in shadow it remains warm, never grey like glass. */
const GLOW = 0.085;

/** Measures of a sheet, and how open the cover above him is. */
export interface Sheet {
	length: number;
	bottom: number;
	top: number;
	cover: number;
}

export interface Face {
	map: THREE.Texture;
	color: THREE.Color;
}

/** The two faces have the same shape but different lights: only the colors of the vertices are of each. */
function faceGeometry(shape: THREE.BufferGeometry): THREE.BufferGeometry {
	const geometry = new THREE.BufferGeometry();
	geometry.setIndex(shape.index);
	for (const name of ['position', 'normal', 'uv']) geometry.setAttribute(name, shape.getAttribute(name));
	const vertices = (STEPS + 1) * (ROWS + 1);
	geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(vertices * 3).fill(1), 3));
	return geometry;
}

function paper({ map, color }: Face, side: THREE.Side): THREE.MeshStandardMaterial {
	return new THREE.MeshStandardMaterial({
		map,
		color,
		side,
		roughness: 1,
		vertexColors: true,
		emissive: color.clone().multiply(new THREE.Color(1, 0.96, 0.88)),
		emissiveMap: map,
		emissiveIntensity: GLOW
	});
}

/** Give a sheet the color of his card. */
function dye({ material }: THREE.Mesh, color: THREE.Color): void {
	const sheet = material as THREE.MeshStandardMaterial;
	sheet.color.copy(color);
	sheet.emissive.copy(color).multiply(WARMTH);
}

const WARMTH = new THREE.Color(1, 0.96, 0.88);

/** How much light comes, column per column, between two leaves open like that. */
function light(geometry: THREE.BufferGeometry, gap: number): void {
	const color = geometry.getAttribute('color');
	for (let column = 0; column <= STEPS; column++) {
		const value = wedgeLight(gap, column / STEPS);
		for (let row = 0; row <= ROWS; row++) {
			// The shadow on the paper is brown: the blue turns out before the red.
			color.setXYZ(row * (STEPS + 1) + column, value, value ** 1.08, value ** 1.22);
		}
	}
	color.needsUpdate = true;
}

/**
 * The fold of the guard card: a tape that combines the inside of the cover to the first sheet, and covers the
 * vacuum.
 */
export class Joint {
	readonly mesh: THREE.Mesh;
	private readonly geometry = new THREE.PlaneGeometry(1, 1, JOINT_STEPS, 1);

	constructor(face: Face) {
		const material = paper(face, THREE.DoubleSide);
		material.vertexColors = false;
		this.mesh = new THREE.Mesh(this.geometry, material);
		this.mesh.receiveShadow = true;
		this.mesh.frustumCulled = false;
		// The tape is tight: of the drawing takes a strip, not all the crushed sheet.
		const uv = this.geometry.getAttribute('uv');
		for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * JOINT_SHARE);
	}

	/** From the inside of the cover to the seam, with the paper that gives a little to the book spine. */
	span(cover: THREE.Vector3, seam: THREE.Vector3, bottom: number, top: number): void {
		const position = this.geometry.getAttribute('position');
		const sag = 0.02 * Math.hypot(cover.x - seam.x, cover.z - seam.z);
		for (let i = 0; i <= JOINT_STEPS; i++) {
			const t = i / JOINT_STEPS;
			const x = cover.x + (seam.x - cover.x) * t - sag * Math.sin(Math.PI * t);
			const z = cover.z + (seam.z - cover.z) * t;
			position.setXYZ(i, x, top, z);
			position.setXYZ(i + JOINT_STEPS + 1, x, bottom, z);
		}
		position.needsUpdate = true;
		this.geometry.computeVertexNormals();
	}

	tint(color: THREE.Color): void {
		dye(this.mesh, color);
	}
}

export class Leaf {
	readonly meshes: readonly [THREE.Mesh, THREE.Mesh];
	private readonly shape = new THREE.PlaneGeometry(1, 1, STEPS, ROWS);
	/** The shape it has now: if it does not change, it does not remake. */
	private state = '';

	constructor(recto: Face, verso: Face) {
		this.meshes = [
			new THREE.Mesh(faceGeometry(this.shape), paper(recto, THREE.FrontSide)),
			new THREE.Mesh(faceGeometry(this.shape), paper(verso, THREE.BackSide))
		];
		for (const mesh of this.meshes) {
			mesh.receiveShadow = true;
			mesh.frustumCulled = false;
		}
		this.meshes[0].castShadow = true;
	}

	/** `above` and `below`: how open they are, compared to this, the sheet before and after. */
	bend(
		hinge: Hinge,
		{ length, bottom, top, cover }: Sheet,
		lift: number,
		above: number,
		below: number
	): void {
		const state = [hinge.angle, hinge.bend, hinge.curl, cover, length, above, below].join();
		if (state === this.state) return;
		this.state = state;
		const position = this.shape.getAttribute('position');
		const points = sheetShape(hinge, length, STEPS, cover);
		const side = Math.cos(hinge.angle);
		const shift = lift * side;
		const free = Math.min(1, cover, side > 0 ? above : below);
		for (let row = 0; row <= ROWS; row++) {
			const v = row / ROWS;
			const y = top + (bottom - top) * v;
			// The free edge just undulates, attenuated by the weight of the nearby sheets.
			const wave = free * (0.0037 + 0.0022 * Math.sin(14 * v + lift * 2000) + 0.0014 * Math.cos(23 * v));
			for (const [column, flat] of points.entries()) {
				const at = hinge.curl > 0.002 ? curled(points, column, (y - bottom) / length, hinge, length) : null;
				const { out, back } = at ?? flat;
				position.setXYZ(
					row * (STEPS + 1) + column,
					out + shift + wave * (column / STEPS) ** 3 * Math.abs(side),
					at ? bottom + at.up * length : y,
					-back
				);
			}
		}
		position.needsUpdate = true;
		this.shape.computeVertexNormals();
		light(this.meshes[0].geometry, above);
		light(this.meshes[1].geometry, below);
	}

	tint(color: THREE.Color): void {
		for (const mesh of this.meshes) dye(mesh, color);
	}
}
