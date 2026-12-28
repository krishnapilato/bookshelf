"""Model the oak shelf: a rounded board with a natural front edge and the lettering carved into it.

Run npm run model, or pass the output path directly:
blender -b --factory-startup -P blender/plank.py -- src/lib/shelf3d/wood/plank.glb

One unit is one scene pixel. The board is longer than any screen: src/lib/shelf3d/plank.ts shortens it to the
view. Vertex color holds the light lost towards the wall, under the lip and inside the cuts.
"""

import math
import os
import sys

import bpy
import bmesh  # Available only after bpy.

LENGTH, COLUMNS = 4000, 160
BACK, FRONT = -292, 62
THICK, ROUND, UNDER = 33, 5, 26
# Wood image, in scene pixels (blender/wood.py).
IMAGE_LENGTH, IMAGE_ACROSS = 1716, 244

# The site's Roboto Flex at weight 440, only these letters and without overlapping outlines, which cannot be cut
# (fontTools: subset, then instancer with OverlapMode.REMOVE).
FONT = "blender/lettering.ttf"
SIZE, CAPITALS = 12.6, 11.6
# Wide enough that no cut touches the next letter.
TRACKING = 1.15
# Vertex color stops at 1, but the lower rim shines more than the board (the same in src/lib/shelf3d/plank.ts).
BRIGHTEST = 1.4
# The walls slope in by this much from the rim to the bottom, as a chisel leaves them.
SLOPE, DEPTH = 0.75, 2.4


def wander(x):
    """The edge of the tree: long waves and a few small ones."""
    return 2.1 * math.sin(x * 0.0083 + 1.3) + 1.3 * math.sin(x * 0.0217 + 4.1) + 0.5 * math.sin(x * 0.071 + 0.4) - 3


def profile():
    """From the wall to the underside of the lip: depth, height and distance along the surface."""
    points = [(z, 0) for z in (BACK, -180, -90, -30, 0, 30, FRONT - ROUND)]
    for cy, start in ((-ROUND, math.pi / 2), (ROUND - THICK, 0)):
        for i in range(1, 5):
            angle = start - i / 4 * math.pi / 2
            points.append((FRONT - ROUND + ROUND * math.cos(angle), cy + ROUND * math.sin(angle)))
    points.append((FRONT - UNDER, -THICK))
    along, rows = 0, []
    for i, (z, y) in enumerate(points):
        if i:
            along += math.dist((z, y), points[i - 1])
        rows.append((z, y, along))
    return rows


def at(x, y, z):
    """Scene axes (y up, z towards the reader) in Blender's."""
    return (x, -z, y)


def surface(x, z):
    edge = max(0, (z - FRONT + ROUND * 3) / (ROUND * 3))
    return z + wander(x) * edge


def board(rows):
    """A closed solid, so the letters can be subtracted from it."""
    mesh = bmesh.new()
    xs = [(i / COLUMNS - 0.5) * LENGTH for i in range(COLUMNS + 1)]
    outline = [(z, y) for z, y, _ in rows] + [(BACK, -THICK)]
    rings = [[mesh.verts.new(at(x, y, surface(x, z))) for z, y in outline] for x in xs]
    for left, right in zip(rings, rings[1:]):
        for i in range(len(outline)):
            j = (i + 1) % len(outline)
            mesh.faces.new((left[i], left[j], right[j], right[i]))
    mesh.faces.new(rings[0])
    mesh.faces.new(reversed(rings[-1]))
    bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces)
    return finished(mesh, "Plank")


def finished(mesh, name):
    data = bpy.data.meshes.new(name)
    mesh.to_mesh(data)
    mesh.free()
    thing = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(thing)
    return thing


def chisel(curve):
    curve.dimensions = "2D"
    curve.fill_mode = "BOTH"
    curve.resolution_u = 2
    curve.extrude, curve.bevel_depth, curve.bevel_resolution = 0, SLOPE, 0
    thing = bpy.data.objects.new(curve.name, curve)
    bpy.context.collection.objects.link(thing)
    bpy.context.view_layer.update()
    return thing


def word(text):
    curve = bpy.data.curves.new(text, "FONT")
    curve.body, curve.size, curve.space_character = text, SIZE, TRACKING
    curve.font = bpy.data.fonts.load(os.path.abspath(FONT), check_existing=True)
    return chisel(curve)


def mark():
    """The two books of the logo."""
    curve = bpy.data.curves.new("Mark", "CURVE")
    for x, y, width, height in ((0, 0, 18, 96), (28, 0, 68, 18)):
        line = curve.splines.new("POLY")
        line.points.add(3)
        for point, (px, py) in zip(line.points, ((x, y), (x + width, y), (x + width, y + height), (x, y + height))):
            point.co = (px * CAPITALS / 96, py * CAPITALS / 96, 0, 1)
        line.use_cyclic_u = True
    return chisel(curve)


def cutter():
    """The lettering, centered on the front and bent along its edge."""
    pieces = [(mark(), 9), (word("Bookshelf"), 24), (word("Khova Krishna Pilato"), 0)]
    spans = [(min(c[0] for c in piece.bound_box), max(c[0] for c in piece.bound_box)) for piece, _ in pieces]
    total = sum(b - a for a, b in spans) + sum(gap for _, gap in pieces)
    base = -THICK / 2 - CAPITALS / 2
    left, mesh = -total / 2, bmesh.new()
    graph = bpy.context.evaluated_depsgraph_get()
    for (piece, gap), (a, b) in zip(pieces, spans):
        part = bpy.data.meshes.new_from_object(piece.evaluated_get(graph))
        for vertex in part.vertices:
            x = vertex.co.x - a + left
            vertex.co = at(x, vertex.co.y + base, FRONT + wander(x) + vertex.co.z * DEPTH / SLOPE)
        mesh.from_mesh(part)
        print(f"{piece.name}: from {left:.1f} to {left + b - a:.1f}")
        left += b - a + gap
        bpy.data.objects.remove(piece)
    bmesh.ops.remove_doubles(mesh, verts=mesh.verts, dist=0.001)
    bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces)
    loose = sum(not edge.is_manifold for edge in mesh.edges)
    if loose:
        raise RuntimeError(f"The letters are not closed: {loose} open edges")
    return finished(mesh, "Letters")


def carve(plank, letters):
    cut = plank.modifiers.new("Carving", "BOOLEAN")
    cut.object, cut.operation, cut.solver = letters, "DIFFERENCE", "EXACT"
    # The slopes cross each other in tight corners, as in "v".
    cut.use_self = cut.use_hole_tolerant = True
    graph = bpy.context.evaluated_depsgraph_get()
    data = bpy.data.meshes.new_from_object(plank.evaluated_get(graph))
    plank.modifiers.clear()
    plank.data = data
    bpy.data.objects.remove(letters)


def strip_hidden(data):
    """The back, the bottom and the two ends are never seen."""
    mesh = bmesh.new()
    mesh.from_mesh(data)

    def hidden(face):
        points = [vertex.co for vertex in face.verts]
        ends = all(abs(abs(p.x) - LENGTH / 2) < 0.01 for p in points)
        back = all(p.y > -BACK - 0.01 for p in points)
        bottom = all(p.z < 0.01 - THICK for p in points) and any(p.y > -BACK - 0.01 for p in points)
        return ends or back or bottom

    bmesh.ops.delete(mesh, geom=[face for face in mesh.faces if hidden(face)], context="FACES")
    bmesh.ops.triangulate(mesh, faces=mesh.faces)
    mesh.to_mesh(data)
    mesh.free()


def dress(data, rows):
    """Wood coordinates, and the light each point loses."""
    total = rows[-1][2]
    front = [(y, along) for z, y, along in rows if along >= rows[6][2]]

    def along(y, z):
        if y > -0.001:
            return min(rows[6][2], z - BACK)
        for (y0, a0), (y1, a1) in zip(front, front[1:]):
            if y1 <= y <= y0 and y0 > y1:
                return a0 + (a1 - a0) * (y0 - y) / (y0 - y1)
        return total

    while data.uv_layers:
        data.uv_layers.remove(data.uv_layers[0])
    uv = data.uv_layers.new(name="UVMap")
    light = data.color_attributes.new("Light", "FLOAT_COLOR", "CORNER")
    data.color_attributes.active_color = light
    places, lights = [], []
    for vertex in data.vertices:
        x, y, z = vertex.co.x, vertex.co.z, -vertex.co.y
        depth = min(1, max(0, (z - BACK) / (FRONT - BACK)))
        shade = (0.52 + 0.48 * min(1, depth * 1.25)) * (1 - 0.29 * (y / THICK) ** 2)
        carved = min(1, max(0, (FRONT + wander(x) - z) / DEPTH)) if -THICK + ROUND < y < -ROUND else 0
        lights.append((shade, carved))
        under = total if y < 0.01 - THICK and z < FRONT - UNDER + 0.01 else along(y, z)
        # The image ends where the underside begins. The exporter turns v upside down: here it is already turned.
        places.append((x / IMAGE_LENGTH + 0.5, 1 - max(0, total - UNDER - under) / IMAGE_ACROSS))
    # How much the walls around each point of a cut look up (1) or down (-1).
    facing = [0.0] * len(data.vertices)
    walls = [face for face in data.polygons if any(lights[i][1] > 0.4 for i in face.vertices)]
    for face in walls:
        for i in face.vertices:
            facing[i] += face.normal.z * face.area
    cut = {face.index for face in walls}
    for face in data.polygons:
        face.use_smooth = True
        for loop, i in zip(face.loop_indices, face.vertices):
            uv.data[loop].uv = places[i]
            shade, carved = lights[i]
            if face.index in cut:
                up = min(1, max(-1, facing[i] * 2))
                rim, bottom = 0.72 + 0.62 * up, 0.2 + 0.1 * up
                shade *= rim + (bottom - rim) * carved
            # Deep in the wood, light comes back warmer.
            warm = carved if face.index in cut else 0
            tone = (shade, shade * (1 - 0.2 * warm), shade * (1 - 0.42 * warm))
            light.data[loop].color = (*(channel / BRIGHTEST for channel in tone), 1)
    data.set_sharp_from_angle(angle=math.radians(35))


if __name__ == "__main__":
    output = sys.argv[sys.argv.index("--") + 1]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rows = profile()
    plank = board(rows)
    carve(plank, cutter())
    strip_hidden(plank.data)
    dress(plank.data, rows)
    plank.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(output), export_format="GLB", export_yup=True,
                              use_selection=True, export_materials="NONE", export_vertex_color="ACTIVE")
    print(f"Exported {output}: {len(plank.data.polygons)} triangles, {os.path.getsize(output) // 1024} kB")
