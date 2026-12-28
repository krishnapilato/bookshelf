/** The 3D book and what it takes to draw it: both the shelf and the flight in the card use it. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GROUND_SHADOW, SHELF_DEPTH, WALL_GAP, WALL_SHADOW } from './measures.ts';

export const TILT = THREE.MathUtils.degToRad(20);
export const LEAN = 0.04;
/** Distance and height of the observer, in pixels: the closer, the more the perspective is strong. */
const VIEW_DISTANCE = 1800;
export const VIEW_HEIGHT = 360;

const models = new Map<string, Promise<THREE.Group>>();

/** The model is unloaded once and remains in memory for the whole visit. */
export function loadBookModel(url: string): Promise<THREE.Group> {
	const known = models.get(url);
	if (known) return known;
	const model = document.fonts
		.load(`600 40px "Roboto Flex Variable"`)
		.then(() => new GLTFLoader().loadAsync(url))
		.then((gltf) => gltf.scene);
	models.set(url, model);
	model.catch(() => {
		models.delete(url);
	});
	return model;
}

export function addLights(scene: THREE.Scene): THREE.DirectionalLight[] {
	// Light of the neutral day, like the blue background of the interface: no warm wood that colors.
	scene.add(new THREE.HemisphereLight(0xffffff, 0xc9ced6, 1.6));
	const key = new THREE.DirectionalLight(0xfffcf7, 1.6);
	// Nearly in front and from above: the shadow falls short, behind and under the books, never as a side block.
	key.position.set(-200, 1100, 1400);
	const top = new THREE.DirectionalLight(0xffffff, 0.8);
	top.position.set(300, 1500, -500);
	// Only the key light casts shadows, avoiding a second shadow pass for the fill light.
	for (const light of [key]) {
		light.castShadow = true;
		const resolution = window.innerWidth < 900 ? 1024 : 2048;
		light.shadow.mapSize.set(resolution, resolution);
		light.shadow.radius = 6;
		light.shadow.bias = -0.0004;
		light.shadow.camera.near = 10;
		light.shadow.camera.far = 6000;
		scene.add(light, light.target);
	}
	scene.add(top, top.target);
	return [key, top];
}

/** Lighting relative to the base: same appearance in the canvas of the shelves and the flight. */
export function placeLights(lights: THREE.DirectionalLight[], floor: number): void {
	for (const [index, light] of lights.entries()) {
		light.position.y = floor + (index === 0 ? 1100 : 1500);
		light.target.position.set(0, floor, -100);
	}
}

export function fitShadows(lights: THREE.DirectionalLight[], width: number, height: number): void {
	for (const light of lights) {
		if (!light.castShadow) continue;
		const box = light.shadow.camera;
		box.left = -width;
		box.right = width;
		box.top = height * 1.5;
		box.bottom = -height * 1.5;
		box.updateProjectionMatrix();
	}
}

export function matchingEyeHeight(
	source: Pick<DOMRect, 'top' | 'height'>,
	target: Pick<DOMRect, 'top' | 'height'>
): number {
	return VIEW_HEIGHT + target.top + target.height / 2 - (source.top + source.height / 2);
}

function shadowCatcher(opacity: number): THREE.Mesh {
	const mesh = new THREE.Mesh(
		new THREE.PlaneGeometry(1, 1),
		// Just receives shadows: you don't have to cover the table and hips, which come back.
		new THREE.ShadowMaterial({ color: 0x1c2733, opacity, depthWrite: false })
	);
	mesh.receiveShadow = true;
	return mesh;
}

/**
 * Where the shadows of the books fall: the shelf below and the wall behind. Transparent, the rest is of the
 * page.
 */
export interface ShadowRoom {
	/** `floor` is the base of the books; width and height are those of the view. */
	place: (floor: number, width: number, height: number) => void;
	/** 0 no shadow, 1 that of the shelf. `ground`: even on the ground, if there is no table to receive them. */
	setStrength: (strength: number, ground: boolean) => void;
	dispose: () => void;
}

export function createShadowRoom(scene: THREE.Scene): ShadowRoom {
	const ground = shadowCatcher(GROUND_SHADOW);
	ground.rotation.x = -Math.PI / 2;
	const wall = shadowCatcher(WALL_SHADOW);
	scene.add(ground, wall);
	return {
		place(floor, width, height) {
			// Only the shelf plan receives shadow: in front of the books there is nothing to fall on.
			ground.scale.set(width * 3, SHELF_DEPTH, 1);
			ground.position.set(0, floor, -SHELF_DEPTH / 2);
			// The wall immediately behind the backs: the shadow remains a narrow halo, does not stretch on the
			// side. Three times the view and rested on the shelf: under the edge does not receive shadows.
			wall.scale.set(width * 3, height * 3, 1);
			wall.position.set(0, floor + height * 1.5, -WALL_GAP);
		},
		setStrength(strength, onGround) {
			wall.visible = strength > 0;
			ground.visible = onGround && strength > 0;
			(ground.material as THREE.Material).opacity = GROUND_SHADOW * strength;
			(wall.material as THREE.Material).opacity = WALL_SHADOW * strength;
		},
		dispose() {
			for (const mesh of [ground, wall]) {
				mesh.geometry.dispose();
				(mesh.material as THREE.Material).dispose();
			}
		}
	};
}

export function createRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
	const renderer = new THREE.WebGLRenderer({
		canvas,
		alpha: true,
		antialias: true,
		powerPreference: 'low-power'
	});
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
	// Without, the first cleaning would be black and full: a dark lightning to the first drawing.
	renderer.setClearColor(0x000000, 0);
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFShadowMap;
	return renderer;
}

/**
 * Room with the decentralized objective: the observer stands a little higher, but on the z=0 plane a unit
 * remains a pixel of the page, so 3D books fall exactly on their buttons.
 */
export function alignCamera(
	camera: THREE.PerspectiveCamera,
	width: number,
	height: number,
	eyeHeight = VIEW_HEIGHT
): void {
	const fullHeight = height + 2 * eyeHeight;
	camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(fullHeight / 2 / VIEW_DISTANCE));
	camera.aspect = width / fullHeight;
	camera.position.set(0, eyeHeight, VIEW_DISTANCE);
	camera.setViewOffset(width, fullHeight, 0, 2 * eyeHeight, width, height);
	camera.near = 10;
	camera.far = VIEW_DISTANCE * 4;
	camera.updateProjectionMatrix();
}
