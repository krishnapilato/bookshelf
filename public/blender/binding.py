"""Bake cloth, worn paper and surface relief for the catalog's book bindings.

The top half is a neutral hard-light overlay. The lower half stores height,
roughness and metalness for the book in hand. Eight spine samples precede
four board samples. The scene reuses this atlas for every edition.
"""
import os
import sys

import bpy
import numpy as np

HEIGHT = 640
rng = np.random.default_rng(8142)


def surface(width, index):
    y, x = np.indices((HEIGHT, width), dtype=float)

    def noise(scale):
        # Smooth value noise at a chosen fibre or stain scale.
        u, v = x / scale, y / scale
        i, j = u.astype(int), v.astype(int)
        a, b = u - i, v - j
        a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
        grid = rng.normal(size=(HEIGHT // scale + 2, width // scale + 2))
        top = grid[j, i] * (1 - a) + grid[j, i + 1] * a
        bottom = grid[j + 1, i] * (1 - a) + grid[j + 1, i + 1] * a
        return top * (1 - b) + bottom * b

    grain = rng.normal(size=x.shape)
    fleck, nap, cloud, dye = (noise(n) for n in (2, 7, 26, 91))
    side = np.minimum(x, width - x - 1)
    end = np.minimum(y, HEIGHT - y - 1)
    edge = np.minimum(side, end)
    corner = np.exp(-(side + end) / 22)
    # Stagger the warp against the weft. Some bindings have finer coated paper.
    pitch = (3.3, 4.1, 2.8, 3.6)[index % 4]
    weave = np.sin(x * np.pi * 2 / pitch + nap * 0.26) * np.cos(y * 1.65 + cloud)
    fibre = (grain * 0.55 + weave * (0.25 if index % 3 == 0 else 1.35) + fleck * 0.54)
    # Torn cloth reveals lighter board in broken patches, strongest at the corners.
    damage = 1.4 + 11 * corner + 1.6 * nap + 1.3 * fleck + grain - edge
    bare = np.clip(damage / 3, 0, 1)
    dust = np.exp(-y / 24) * np.clip(0.7 + 0.32 * cloud + 0.54 * fleck + 0.65 * grain, 0, 2)
    grime = np.exp(-edge / 21) * np.maximum(0, 0.58 + 0.44 * cloud + 0.32 * nap)
    # Finger marks and local depressions, with a slight ridge around compressed fibres.
    hollows = np.zeros_like(x)
    for i in range(10):
        cx = rng.choice([0, width]) + rng.normal() * 7
        cy = rng.uniform(0, HEIGHT)
        radius = rng.uniform(5, 23)
        d = ((x - cx) / radius) ** 2 + ((y - cy) / (radius * 1.65)) ** 2
        hollows += np.exp(-d * 2) - 0.24 * np.exp(-((d - 1) / 0.38) ** 2)
        grime += np.exp(-d / 3) * np.maximum(0, 0.72 + nap * 0.27)
    # Dust motes and scattered foxing clustered near the margins.
    motes = (grain > 2.17 + np.minimum(edge / 22, 1.3)) * rng.uniform(0.1, 1, x.shape)
    foxing = np.clip((fleck + 0.38 * nap + 0.28 * grain - 1.94) * 2, 0, 1)
    tone = 127 + 9 * fibre + 3 * nap + 3 * cloud + 4 * dye - 23 * grime - 18 * hollows
    warmth = np.array([1.0, 0.82, 0.57])
    color = tone[..., None] + (bare * 91 + dust * 21 + motes * 79)[..., None] * warmth
    color -= (foxing * 44 + grime * 6)[..., None] * np.array([0.6, 1, 1.4])
    bump = 128 + 13 * fibre + 3 * nap - 65 * hollows - 32 * bare + 9 * dust
    rough = 174 + 14 * nap + 10 * grain - 42 * grime + 56 * bare + 38 * dust
    relief = np.stack((bump, rough, np.zeros_like(bump)), axis=-1)
    return np.vstack((color, relief))


def export(path):
    atlas = np.hstack([surface(width, i) for i, width in enumerate([96] * 8 + [416] * 4)])
    height, width, _ = atlas.shape
    image = bpy.data.images.new("Binding wear", width, height)
    pixels = np.ones((height, width, 4), dtype=np.float32)
    pixels[..., :3] = np.flipud(np.clip(atlas / 255, 0, 1))
    image.pixels.foreach_set(pixels.ravel())
    image.file_format = "WEBP"
    image.filepath_raw = os.path.abspath(path)
    image.save(quality=54)


if __name__ == "__main__":
    export(sys.argv[-1])
