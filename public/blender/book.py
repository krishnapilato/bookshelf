"""Generate the detailed book and the lightweight shelf model.

Run npm run model to build both variants, or export the detailed model with:
blender -b --factory-startup -P blender/book.py -- static/models/book.glb

The hardcover has curved boards, recessed hinges, endpapers, a rounded spine,
a concave fore edge, and two-tone headbands. Vertex colors capture contact
shadows and wear. Parts share materials to reduce draw calls. The detailed
model keeps the spine and front cover on separate pivots for animation.

The app scales the model from a height of 1 and a thickness of SPINE_THICKNESS.
The origin is at the foot of the spine. Label, Cover and Pages identify the
spine face, cover boards and text block edges. In glTF, Y is up, the spine
faces +Z, and the book extends along -Z.
"""

import math
import sys

import bpy
import bmesh

SPINE_THICKNESS = 0.14
BOOK_DEPTH = 0.7
BOARD = 0.012
OVERHANG = 0.014
SPINE_BULGE = 0.016
# The spine is a thin curved shell separate from the text block. The block has a round back and concave fore edge.
SPINE_BOARD = 0.0055
BLOCK_BACK = 0.033
BLOCK_ROUND = 0.017
SPINE_SEGMENTS = 8 if "--shelf" in sys.argv else 24
CORNER = 0.011
WARP = 0.0022
# At shelf scale, about a third of the geometry gives the same visible result.
SHELF = "--shelf" in sys.argv


def material(name, rgb, roughness):
    mat = bpy.data.materials.new(name)
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def planar_uvs(bm, x, y, z):
    """UV 0...1 projected on each face according to its main axis."""
    uv = bm.loops.layers.uv.new("UVMap")
    span = lambda value, lo, hi: (value - lo) / (hi - lo)
    for face in bm.faces:
        n = face.normal
        for loop in face.loops:
            co = loop.vert.co
            if abs(n.y) >= max(abs(n.x), abs(n.z)):
                loop[uv].uv = (span(co.x, *x), span(co.z, *z))
            elif abs(n.x) >= abs(n.z):
                loop[uv].uv = (span(co.y, *y), span(co.z, *z))
            else:
                loop[uv].uv = (span(co.x, *x), span(co.y, *y))


def box_mesh(x, y, z, cuts_x=0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x = x[0] if v.co.x < 0 else x[1]
        v.co.y = y[0] if v.co.y < 0 else y[1]
        v.co.z = z[0] if v.co.z < 0 else z[1]
    if cuts_x:
        along_x = [e for e in bm.edges if abs(e.verts[0].co.x - e.verts[1].co.x) > 1e-6]
        bmesh.ops.subdivide_edges(bm, edges=along_x, cuts=cuts_x, use_grid_fill=True)
    bm.normal_update()
    return bm


def add_object(name, bm, materials, bevel=0.0):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for mat in materials:
        mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if bevel:
        modifier = obj.modifiers.new("Bevel", "BEVEL")
        modifier.width = bevel
        modifier.segments = 1 if SHELF else 3
        modifier.limit_method = "ANGLE"
    return obj


def spine(cover, label):
    """The spine face (-Y in Blender) bulges at the center."""
    half = SPINE_THICKNESS / 2
    x, y, z = (-half, half), (0.0, BOARD), (0.0, 1.0)
    bm = box_mesh(x, y, z, cuts_x=SPINE_SEGMENTS)
    # Spine caps have small raised lips with a recessed groove below.
    vertical = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 0.9]
    levels = (0, 0.008, 0.021, 0.979, 0.992, 1)
    bmesh.ops.subdivide_edges(bm, edges=vertical, cuts=len(levels) - 2, use_grid_fill=True)
    for v in bm.verts:
        v.co.z = levels[round(v.co.z * (len(levels) - 1))]
        # Compress both sides of the binding together along the head and tail.
        if v.co.z > 0.97:
            v.co.z -= 0.0038 * math.exp(-((v.co.x + 0.036) / 0.021) ** 2) * (v.co.z - 0.97) / 0.03
        elif v.co.z < 0.03:
            v.co.z += 0.0026 * math.exp(-((v.co.x - 0.05) / 0.016) ** 2) * (0.03 - v.co.z) / 0.03
        round_ = 1 - (v.co.x / half) ** 2
        if v.co.y < BOARD / 2:
            end = min(v.co.z, 1 - v.co.z)
            lip = 0.0025 if end < 0.01 else -0.001 if end < 0.025 else 0
            v.co.y -= SPINE_BULGE * round_ + lip * (0.6 + 0.4 * round_)
        else:
            # The inside follows the same curve, with the thickness of the boards at the ends and the thin spine shell at the center.
            edge = min(1.0, max(0.0, (abs(v.co.x / half) - 0.7) / 0.13))
            edge = edge * edge * (3 - 2 * edge)
            v.co.y = SPINE_BOARD + (BOARD - SPINE_BOARD) * edge - SPINE_BULGE * round_
    bm.normal_update()
    for face in bm.faces:
        face.material_index = 1 if face.normal.y < -0.5 else 0
    planar_uvs(bm, x, (-SPINE_BULGE, BOARD), z)
    for face in bm.faces:
        face.smooth = face.material_index == 1
    return add_object("Spine", bm, [cover, label], bevel=0.004)


def flat_box(name, x, y, z, mat, bevel=0.0):
    bm = box_mesh(x, y, z)
    planar_uvs(bm, x, y, z)
    return add_object(name, bm, [mat], bevel)


def rounded_outline(y0, y1, z0, z1, radius, steps=5):
    """The board outline is straight at the spine and rounded at the fore edge."""
    points = [(y0, z0)]
    for cy, cz, start in ((y1 - radius, z0 + radius, -90), (y1 - radius, z1 - radius, 0)):
        for i in range(steps + 1):
            angle = math.radians(start + 90 * i / steps)
            points.append((cy + radius * math.cos(angle), cz + radius * math.sin(angle)))
    points.append((y0, z1))
    return points


def board(side, cover, printed):
    """Make a recessed hinge and round the edges of the cover board."""
    half = SPINE_THICKNESS / 2
    bm = bmesh.new()
    # The cloth follows the groove and rises onto the board. It overlaps the spine shoulder to close the gap.
    channel = [(BOARD - 0.007, 0), (0.02, 0), (0.028, -0.0016), (0.034, -0.0042), (0.041, -0.005),
               (0.048, -0.0042), (0.056, -0.0012), (0.063, 0)]
    rings = []
    for depth, recess in channel:
        outer, inner = side * (half + recess), side * (half - BOARD)
        rings.append([bm.verts.new(p) for p in [
            (outer, depth, 0), (inner, depth, 0), (inner, depth, 1), (outer, depth, 1)]])
    bm.faces.new(tuple(reversed(rings[0])))
    for a, b in zip(rings, rings[1:]):
        for j in range(4):
            face = bm.faces.new((a[j], a[(j + 1) % 4], b[(j + 1) % 4], b[j]))
            face.smooth = True
    # The board is rigid with a slight warp from moisture.
    outline = rounded_outline(0.063, BOOK_DEPTH, 0.0, 1.0, CORNER, 2 if SHELF else 5)
    rows = 3 if SHELF else 12
    # Extra cross sections localize the impact near the exposed corners.
    levels = (0, 0.045, 0.5, 0.955, 1) if SHELF else (0, 0.014, 0.035, 0.076, 0.25, 0.5, 0.75, 0.93, 0.97, 0.986, 1)
    def warp(y, z):
        # Warp the outer face only. The inner face stays flat against the pastedown.
        if not outer_face:
            return 0
        t = (y - 0.063) / (BOOK_DEPTH - 0.063)
        corner = z if side > 0 else 1 - z
        bruise = 0.0042 * math.exp(-((1 - t) / 0.071) ** 2 - (corner / 0.042) ** 2)
        crease = 0.0026 * math.exp(-((1 - t) / 0.115) ** 2 - ((1 - corner - 0.018) / 0.013) ** 2)
        return bruise + crease + WARP * (t ** 2 - 0.35 * math.sin(math.pi * z) * t)
    for outer_face in (True, False):
        x0 = side * (half if outer_face else half - BOARD)
        grid = []
        for i in range(rows + 1):
            t = i / rows
            y = 0.063 + (BOOK_DEPTH - CORNER - 0.063) * t
            grid.append([bm.verts.new((x0 - side * warp(y, z), y, z)) for z in levels])
        rim = [(y, z) for y, z in outline if y >= BOOK_DEPTH - CORNER - 1e-6 and 0 < z < 1 or y > BOOK_DEPTH - CORNER]
        edge = [bm.verts.new((x0 - side * warp(y, z), y, z)) for y, z in rim]
        for a, b in zip(grid, grid[1:]):
            for j in range(len(levels) - 1):
                face = bm.faces.new((a[j], b[j], b[j + 1], a[j + 1]))
                face.material_index = 1 if outer_face else 0
                face.smooth = True
        fan = list(reversed(grid[-1])) + edge
        face = bm.faces.new(fan)
        face.material_index = 1 if outer_face else 0
        if outer_face:
            outer_loop = [row[0] for row in grid] + edge + [row[-1] for row in reversed(grid)]
        else:
            inner_loop = [row[0] for row in grid] + edge + [row[-1] for row in reversed(grid)]
    for i in range(len(outer_loop)):
        j = (i + 1) % len(outer_loop)
        bm.faces.new((outer_loop[i], outer_loop[j], inner_loop[j], inner_loop[i]))
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    planar_uvs(bm, (-half, half), (0.063, BOOK_DEPTH), (0, 1))
    uv = bm.loops.layers.uv.active
    for face in bm.faces:
        if face.material_index != 1:
            continue
        for loop in face.loops:
            u = (loop.vert.co.y - 0.063) / (BOOK_DEPTH - 0.063)
            # The atlas keeps both covers readable from the outside.
            if side < 0:
                u = 1 - u
            loop[uv].uv = ((u + (1 if side > 0 else 0)) / 2, loop.vert.co.z)
    add_object("CoverBoard" if side > 0 else "BackBoard", bm, [cover, printed], 0.0032)


def page_block(pages):
    """Shape the text block to suggest signatures within a single mesh."""
    half = SPINE_THICKNESS / 2 - BOARD - 0.002
    bm = bmesh.new()
    rings = []
    steps = 36 if SHELF else 192
    signatures = 12
    for i in range(steps + 1):
        t = i / steps
        x = -half + 2 * half * t
        # Each signature curves at the fold, and its page edges vary slightly.
        phase = (signatures * t) % 1
        valley = math.exp(-((min(phase, 1 - phase) / 0.095) ** 2))
        fold = 0.0017 * valley + 0.00055 * math.sin(math.floor(signatures * t) * 2.4)
        uneven = 0.00075 * math.sin(i * 12.9898) * math.sin(i * 4.1414)
        fore = BOOK_DEPTH - OVERHANG - 0.010 * math.sin(t * math.pi) - fold - uneven
        back = BLOCK_BACK - BLOCK_ROUND * (1 - (x / half) ** 2)
        bottom = OVERHANG + 0.6 * fold + 0.5 * uneven
        top = 1 - OVERHANG - fold + 0.4 * uneven
        rings.append([bm.verts.new(p) for p in [
            (x, back, bottom), (x, fore, bottom),
            (x, fore, top), (x, back, top)]])
    bm.faces.new(tuple(reversed(rings[0])))
    bm.faces.new(rings[-1])
    for a, b in zip(rings, rings[1:]):
        for j in range(4):
            bm.faces.new((a[j], a[(j + 1) % 4], b[(j + 1) % 4], b[j]))
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    planar_uvs(bm, (-half, half), (0.033, BOOK_DEPTH - OVERHANG), (OVERHANG, 1 - OVERHANG))
    add_object("GatheredPages", bm, [pages])


def headbands(cover, pages):
    """Model rounded headbands at the head and tail of the spine with two-tone thread."""
    half = SPINE_THICKNESS / 2 - BOARD - 0.002
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    for z in (OVERHANG + 0.002, 1 - OVERHANG - 0.002):
        rings = []
        for i in range(29):
            x = -half + 2 * half * i / 28
            depth = BLOCK_BACK - 0.004 - BLOCK_ROUND * (1 - (x / half) ** 2)
            rings.append([bm.verts.new((x, depth + 0.004 * math.cos(j * math.tau / 8),
                                       z + 0.004 * math.sin(j * math.tau / 8))) for j in range(8)])
        bm.faces.new(tuple(reversed(rings[0])))
        bm.faces.new(rings[-1])
        for i, (a, b) in enumerate(zip(rings, rings[1:])):
            for j in range(8):
                face = bm.faces.new((a[j], a[(j + 1) % 8], b[(j + 1) % 8], b[j]))
                face.material_index = i % 2
                face.smooth = True
                for loop in face.loops:
                    loop[uv].uv = (0.5, 0.5)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    add_object("SewnHeadbands", bm, [cover, pages])


def shade(co, normal, kind):
    """Encode contact shadows and edge wear in the vertex color. A value of 0.5 is neutral."""
    half = SPINE_THICKNESS / 2
    x, y, z = co
    light = 0.5
    ends = min(z, 1 - z)
    if kind == "Pages":
        # Darken the area near the cover boards and sewing.
        seam = (x / (half - BOARD - 0.002) + 1) * 6
        light -= (0.046 if SHELF else 0.09) * math.exp(-((seam - round(seam)) / 0.11) ** 2)
        light -= 0.10 * max(0.0, 1 - (half - BOARD - abs(x)) / 0.012)
        light -= 0.12 * max(0.0, min(1.0, 1 - (y - 0.033) / 0.05))
    elif kind == "Endpaper":
        light -= 0.16 * max(0.0, 1 - (y - 0.026) / 0.05)
    else:
        if kind == "Label":
            light -= 0.145 * (abs(x) / half) ** 5
            light -= 0.075 * math.exp(-((ends - 0.021) / 0.008) ** 2)
        groove = max(0.0, 1 - abs(y - 0.041) / 0.017)
        light -= 0.17 * groove * (1 if abs(x) > half * 0.7 else 0)
        # Handling and shelf contact wear the spine caps and board corners.
        rub = max(0.0, 1 - ends / 0.016)
        rub = max(rub, max(0.0, 1 - (BOOK_DEPTH - y) / 0.012))
        corner = max(0.0, 1 - ends / 0.05) * max(0.0, 1 - (BOOK_DEPTH - y) / 0.05)
        grain = 0.5 + 0.5 * math.sin(x * 911.0 + y * 377.0 + z * 613.0)
        light += (0.11 * rub + 0.16 * corner) * (0.55 + 0.45 * grain)
        if abs(x) < half - BOARD * 0.5 and y > BOARD:
            light -= 0.08
    return max(0.2, min(0.8, light))


def paint(obj):
    mesh = obj.data
    layer = mesh.color_attributes.new("Shade", "FLOAT_COLOR", "CORNER")
    for polygon in mesh.polygons:
        kind = mesh.materials[polygon.material_index].name
        for index in polygon.loop_indices:
            co = mesh.vertices[mesh.loops[index].vertex_index].co
            value = shade(co, polygon.normal, kind)
            layer.data[index].color = (value, value, value, 1.0)
    mesh.color_attributes.active_color = layer


def merge_parts(name, parts):
    """Apply the bevels and merge the meshes. glTF exports one primitive per material."""
    bpy.ops.object.select_all(action="DESELECT")
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.convert(target="MESH")
    if len(parts) > 1:
        bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = name
    # Weighted normals keep broad faces flat and reflections soft at the edges.
    normal = obj.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
    normal.keep_sharp = True
    bpy.ops.object.modifier_apply(modifier=normal.name)
    paint(obj)


def hinge(name, mesh, point, parent=None):
    """Export the hinge as a glTF node. The closed mesh keeps its print coordinates."""
    pivot = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(pivot)
    pivot.parent = parent
    pivot.location = point
    if parent:
        pivot.location -= parent.location
    part = bpy.data.objects[mesh]
    part.parent = pivot
    part.location = tuple(-value for value in point)
    return pivot


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    cover = material("Cover", (0.12, 0.11, 0.1), 0.7)
    label = material("Label", (0.12, 0.11, 0.1), 0.65)
    pages = material("Pages", (0.93, 0.9, 0.82), 0.9)
    printed = material("CoverPrint", (0.12, 0.11, 0.1), 0.85)
    endpaper = material("Endpaper", (0.79, 0.76, 0.66), 0.95)

    half = SPINE_THICKNESS / 2
    spine(cover, label)
    board(-1, cover, printed)
    board(1, cover, printed)
    for side in (-1, 1):
        x = side * (half - BOARD)
        flat_box("CoverPastedown" if side > 0 else "Pastedown", (x - 0.0008, x + 0.0008), (0.026, BOOK_DEPTH - 0.008),
                 (0.008, 0.992), endpaper, 0.0006)
    page_block(pages)
    if not SHELF:
        headbands(cover, pages)
    parts = list(bpy.context.scene.objects)
    # Keep the moving cover and spine separate on the held book. Merge the shelf model.
    cover_parts = [] if SHELF else [part for part in parts if part.name.startswith("Cover")]
    spine_parts = [] if SHELF else [part for part in parts if part.name == "Spine"]
    merge_parts("BoundBook", [part for part in parts if part not in cover_parts + spine_parts])
    if not SHELF:
        merge_parts("FrontCover", cover_parts)
        merge_parts("SpinePlate", spine_parts)
        back = hinge("SpinePivot", "SpinePlate", (-half + BOARD / 2, 0.004, 0))
        hinge("CoverPivot", "FrontCover", (half - BOARD, 0.02, 0), back)


if __name__ == "__main__":
    output = next(arg for arg in sys.argv[sys.argv.index("--") + 1:] if not arg.startswith("--"))
    build()
    bpy.ops.export_scene.gltf(filepath=output, export_format="GLB", export_apply=True, export_yup=True,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    print(f"Exported model to {output}")
