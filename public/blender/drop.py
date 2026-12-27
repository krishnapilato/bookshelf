"""Caduta sul ripiano, campionata in Blender per WebGL e per la versione CSS."""
import json
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from book import BOOK_DEPTH, SPINE_THICKNESS

HEIGHT = 0.21
RELEASE = 0.42
FPS = 120
FRAMES = 72


def rigid(size, position, restitution, passive=False):
    bpy.ops.mesh.primitive_cube_add(size=1, location=position)
    obj = bpy.context.object
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.rigidbody.object_add()
    body = obj.rigid_body
    body.type = "PASSIVE" if passive else "ACTIVE"
    body.collision_shape = "BOX"
    body.use_margin = True
    body.collision_margin = 0.0001
    body.restitution = restitution
    body.mass = size[0] * 20
    return obj


def bake():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    rigid((1, 1, 0.04), (0, 0, -0.02), 0.5, True)
    # Due involucri di collisione per le legature leggere e pesanti.
    books = [rigid((HEIGHT * SPINE_THICKNESS * scale, HEIGHT * BOOK_DEPTH, HEIGHT),
                   (x, 0, RELEASE + HEIGHT / 2), elasticity)
             for x, scale, elasticity in [(-0.2, 0.6, 0.17), (0.2, 1.4, 0.04)]]
    scene.rigidbody_world.substeps_per_frame = 10
    samples = [[], []]
    for frame in range(1, FRAMES + 2):
        scene.frame_set(frame)
        for obj, track in zip(books, samples):
            height = obj.matrix_world.translation.z - HEIGHT / 2
            track.append(round(height / RELEASE, 5) if height > 0.0007 else 0)
    light, heavy = samples
    contact = next(i for i in range(1, FRAMES) if light[i] <= light[i + 1])
    if not 0 < contact < FRAMES or max(light[contact:]) <= max(heavy[contact:]):
        raise ValueError("Contatto o rimbalzo non valido")
    for track in samples:
        if track[-1] > 0.001:
            raise ValueError("Libro ancora in movimento")
        track[contact] = track[-1] = 0
    return dict(ms=round(1000 * FRAMES / FPS), contact=contact, light=light, heavy=heavy)


if __name__ == "__main__":
    target = Path(__file__).resolve().parents[1] / "src/lib/shelf3d/drop.json"
    target.write_text(json.dumps(bake()) + "\n", encoding="utf-8")
