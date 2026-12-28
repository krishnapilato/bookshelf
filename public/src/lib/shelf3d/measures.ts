/**
 * The measurements that the code, the Blender model and the physics in Rust must have the same. Changing one
 * here is not enough: next to each there is where the other half is located, and measures.test.ts realizes if
 * they don't match.No Three.js in this file: they also import the components that charge immediately.
 */

/** Model (blender/book.py: SPINE_THICKNESS and BOOK_DEPTH), with height 1. */
export const MODEL_THICKNESS = 0.14;
export const MODEL_DEPTH = 0.7;

/** A book is 21 cm tall (physics/src/lib.rs: HEIGHT): from here the scale between pixels and meters. */
export const BOOK_HEIGHT_M = 0.21;
/** kg per meter (physics/src/lib.rs: HEIGHT × DEPTH × DENSITY). */
export const KG_PER_METRE = 20;

/** Depth of the shelf that receives the shadows, and distance of the wall behind the backs (pixel of the scene). */
export const SHELF_DEPTH = 220;
export const WALL_GAP = 140;
/** On the shelf it's just a hint: under the edge you don't have to see a band. */
export const GROUND_SHADOW = 0.06;
export const WALL_SHADOW = 0.12;

/**
 * Where the books rest the table is farther than its edge, so in a closer view: from time to side, in parts of
 * the view and in pixels (material.css: `--shelf-side`). Besides, a book would stand in the void.
 */
const PLANK_SIDE = { share: 0.01724, px: 9 };

export const plankSide = (view: number): number => view * PLANK_SIDE.share + PLANK_SIDE.px;

/** How much the table of the page rises under the books (Shelf.svelte: the margin of `.plank`). */
export const PLANK_OVERLAP = 8;

/**
 * Beyond the edge of the shelf the books in 3D are already there: the perspective makes the side protrude, and
 * while scrolling do not appear suddenly.
 */
export const NEARBY_PX = 300;
