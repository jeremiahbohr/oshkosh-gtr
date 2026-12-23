"""
Generate 3 authentic mid-poly Wisconsin neighborhood homes in Blender 4.0
and export them as glTF 2.0 (.glb) with Draco compression for Oshkosh GTR.

Coordinate convention:
  Blender Z-up with front porch facing -Y  -->  glTF Y-up with front porch facing +Z (south),
  matching `AssetRegistry.cloneHouse()` identically.

Run:
  blender --background --python scripts/blender/generate_wisconsin_homes.py
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix

OUT_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "public", "models", "houses")
)
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, base_color, roughness=0.75, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and emission_strength > 0.0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_house_palette(siding_col, roof_col, shutter_col, door_col, brick_col=(0.45, 0.19, 0.14)):
    return {
        "house_siding": make_mat("house_siding", siding_col, roughness=0.78),
        "house_trim": make_mat("house_trim", (0.95, 0.95, 0.93), roughness=0.52),
        "house_roof": make_mat("house_roof", roof_col, roughness=0.84),
        "house_brick": make_mat("house_brick", brick_col, roughness=0.88),
        "house_stone": make_mat("house_stone", (0.48, 0.46, 0.43), roughness=0.90),
        "house_porch": make_mat("house_porch", (0.38, 0.27, 0.19), roughness=0.80),
        "house_door": make_mat("house_door", door_col, roughness=0.48),
        "house_shutter": make_mat("house_shutter", shutter_col, roughness=0.62),
        "house_window": make_mat("house_window", (0.06, 0.11, 0.19), roughness=0.10, metallic=0.18),
        "house_brass": make_mat("house_brass", (0.85, 0.68, 0.26), roughness=0.25, metallic=0.92),
        "house_lantern": make_mat(
            "house_lantern",
            (1.0, 0.88, 0.58),
            roughness=0.2,
            emission=(1.0, 0.80, 0.42),
            emission_strength=1.4,
        ),
    }


def add_box(name, loc, size, mat, rot=(0.0, 0.0, 0.0), bevel=0.0):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0.0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel,
            segments=2,
            affect="EDGES",
            clamp_overlap=True,
        )
    bm.to_mesh(mesh)
    bm.free()
    obj.location = Vector(loc)
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    return obj


def add_tapered_pillar(name, loc, base_w, top_w, height, mat):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    hb = base_w * 0.5
    ht = top_w * 0.5
    v0 = bm.verts.new((-hb, -hb, 0.0))
    v1 = bm.verts.new((hb, -hb, 0.0))
    v2 = bm.verts.new((hb, hb, 0.0))
    v3 = bm.verts.new((-hb, hb, 0.0))
    v4 = bm.verts.new((-ht, -ht, height))
    v5 = bm.verts.new((ht, -ht, height))
    v6 = bm.verts.new((ht, ht, height))
    v7 = bm.verts.new((-ht, ht, height))
    bm.faces.new((v3, v2, v1, v0))
    bm.faces.new((v4, v5, v6, v7))
    bm.faces.new((v0, v1, v5, v4))
    bm.faces.new((v1, v2, v6, v5))
    bm.faces.new((v2, v3, v7, v6))
    bm.faces.new((v3, v0, v4, v7))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj.location = Vector(loc)
    obj.data.materials.append(mat)
    return obj


def add_cylinder(name, loc, r_bot, r_top, depth, segs, mat):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=r_bot,
        radius2=r_top,
        depth=depth,
    )
    bm.to_mesh(mesh)
    bm.free()
    obj.location = Vector(loc)
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def add_hip_roof(name, loc, w, d, h, ridge_x, mat):
    """Pyramidal or hipped roof centered at loc=(x,y,base_z)."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    hw, hd = w * 0.5, d * 0.5
    hr = max(0.0, min(hw * 0.85, ridge_x * 0.5))
    b0 = bm.verts.new((-hw, -hd, 0.0))
    b1 = bm.verts.new((hw, -hd, 0.0))
    b2 = bm.verts.new((hw, hd, 0.0))
    b3 = bm.verts.new((-hw, hd, 0.0))
    if hr < 0.005:
        top = bm.verts.new((0.0, 0.0, h))
        bm.faces.new((b3, b2, b1, b0))
        bm.faces.new((b0, b1, top))
        bm.faces.new((b1, b2, top))
        bm.faces.new((b2, b3, top))
        bm.faces.new((b3, b0, top))
    else:
        t0 = bm.verts.new((-hr, 0.0, h))
        t1 = bm.verts.new((hr, 0.0, h))
        bm.faces.new((b3, b2, b1, b0))
        bm.faces.new((b0, b1, t1, t0))
        bm.faces.new((b2, b3, t0, t1))
        bm.faces.new((b1, b2, t1))
        bm.faces.new((b3, b0, t0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj.location = Vector(loc)
    obj.data.materials.append(mat)
    return obj


def add_gable_roof(name, loc, w, d, h, ridge_along_y, mat, fascia_mat=None):
    """Pitched gable roof with overhang thickness centered at loc=(x,y,base_z)."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    hw, hd = w * 0.5, d * 0.5
    thick = 0.045
    if ridge_along_y:
        # Gable triangles face -Y (front) and +Y (back)
        b0 = bm.verts.new((-hw, -hd, 0.0))
        b1 = bm.verts.new((hw, -hd, 0.0))
        b2 = bm.verts.new((hw, hd, 0.0))
        b3 = bm.verts.new((-hw, hd, 0.0))
        t0 = bm.verts.new((0.0, -hd, h))
        t1 = bm.verts.new((0.0, hd, h))
        bm.faces.new((b3, b2, b1, b0))
        bm.faces.new((b0, t0, t1, b3))
        bm.faces.new((b1, b2, t1, t0))
        bm.faces.new((b0, b1, t0))
        bm.faces.new((b2, b3, t1))
    else:
        # Gable triangles face -X (left) and +X (right)
        b0 = bm.verts.new((-hw, -hd, 0.0))
        b1 = bm.verts.new((hw, -hd, 0.0))
        b2 = bm.verts.new((hw, hd, 0.0))
        b3 = bm.verts.new((-hw, hd, 0.0))
        t0 = bm.verts.new((-hw, 0.0, h))
        t1 = bm.verts.new((hw, 0.0, h))
        bm.faces.new((b3, b2, b1, b0))
        bm.faces.new((b0, b1, t1, t0))
        bm.faces.new((b2, b3, t0, t1))
        bm.faces.new((b3, b0, t0))
        bm.faces.new((b1, b2, t1))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj.location = Vector(loc)
    obj.data.materials.append(mat)
    # Add crisp fascia trim bargeboards on gable edges if requested
    if fascia_mat is not None and ridge_along_y:
        slope_len = math.hypot(hw, h) + 0.02
        slope_ang = math.atan2(h, hw)
        for fy in (-hd + 0.015, hd - 0.015):
            add_box(
                f"{name}_bargeL_{fy:.2f}",
                (loc[0] - hw * 0.5, loc[1] + fy, loc[2] + h * 0.5),
                (slope_len, 0.032, thick),
                fascia_mat,
                rot=(0.0, -slope_ang, 0.0),
            )
            add_box(
                f"{name}_bargeR_{fy:.2f}",
                (loc[0] + hw * 0.5, loc[1] + fy, loc[2] + h * 0.5),
                (slope_len, 0.032, thick),
                fascia_mat,
                rot=(0.0, slope_ang, 0.0),
            )
    elif fascia_mat is not None and not ridge_along_y:
        slope_len = math.hypot(hd, h) + 0.02
        slope_ang = math.atan2(h, hd)
        for fx in (-hw + 0.015, hw - 0.015):
            add_box(
                f"{name}_bargeF_{fx:.2f}",
                (loc[0] + fx, loc[1] - hd * 0.5, loc[2] + h * 0.5),
                (0.032, slope_len, thick),
                fascia_mat,
                rot=(slope_ang, 0.0, 0.0),
            )
            add_box(
                f"{name}_bargeB_{fx:.2f}",
                (loc[0] + fx, loc[1] + hd * 0.5, loc[2] + h * 0.5),
                (0.032, slope_len, thick),
                fascia_mat,
                rot=(-slope_ang, 0.0, 0.0),
            )
    return obj


def add_clapboard_bands(prefix, center_xy, z_bot, z_top, w, d, mat, step=0.085):
    """Adds subtle proud horizontal lap-siding shadow battens around a rectangular story."""
    z = z_bot + step
    idx = 0
    while z < z_top - 0.02:
        add_box(f"{prefix}_lap_{idx}", (center_xy[0], center_xy[1], z), (w + 0.014, d + 0.014, 0.018), mat)
        z += step
        idx += 1


def add_window(prefix, loc, w, h, facing, mats, shutters=True, mullions=(1, 1)):
    """
    Recessed architectural window with casing, projecting sill, glass pane,
    crisp white mullions, and optional louvered side shutters.
    facing: '-Y' (front), '+Y' (back), '-X' (left), '+X' (right)
    """
    rot_z = {
        "-Y": 0.0,
        "+Y": math.pi,
        "+X": math.pi * 0.5,
        "-X": -math.pi * 0.5,
    }[facing]
    parent = bpy.data.objects.new(f"{prefix}_win", None)
    bpy.context.collection.objects.link(parent)
    parent.location = Vector(loc)
    parent.rotation_euler = (0.0, 0.0, rot_z)

    def child_box(sub, l, s, m):
        o = add_box(f"{prefix}_{sub}", l, s, m)
        o.parent = parent
        return o

    # Outer casing frame (sticks slightly proud of wall toward -Y local)
    frame_d = 0.038
    frame_t = 0.024
    child_box("frame_top", (0.0, -frame_d * 0.5, h * 0.5 + frame_t * 0.4), (w + frame_t * 2.4, frame_d + 0.012, frame_t * 1.15), mats["house_trim"])
    child_box("sill", (0.0, -frame_d * 0.72, -h * 0.5 - frame_t * 0.45), (w + frame_t * 3.0, frame_d + 0.026, frame_t * 1.1), mats["house_trim"])
    child_box("frame_l", (-w * 0.5 - frame_t * 0.5, -frame_d * 0.45, 0.0), (frame_t, frame_d, h + frame_t * 0.4), mats["house_trim"])
    child_box("frame_r", (w * 0.5 + frame_t * 0.5, -frame_d * 0.45, 0.0), (frame_t, frame_d, h + frame_t * 0.4), mats["house_trim"])

    # Dark reflective glass pane (tagged & lit warm yellow by CityNightLights at dusk!)
    child_box("glass", (0.0, -0.012, 0.0), (w, 0.012, h), mats["house_window"])

    # White muntin / mullion dividers
    cols, rows = mullions
    for ci in range(1, cols + 1):
        mx = -w * 0.5 + (w * ci) / (cols + 1)
        child_box(f"mv_{ci}", (mx, -0.022, 0.0), (0.012, 0.014, h), mats["house_trim"])
    for ri in range(1, rows + 1):
        mz = -h * 0.5 + (h * ri) / (rows + 1)
        child_box(f"mh_{ri}", (0.0, -0.022, mz), (w, 0.014, 0.013), mats["house_trim"])

    if shutters:
        sh_w = min(0.095, w * 0.38)
        for side, sx in (("l", -w * 0.5 - frame_t - sh_w * 0.52), ("r", w * 0.5 + frame_t + sh_w * 0.52)):
            child_box(f"shutter_{side}", (sx, -0.020, 0.0), (sh_w, 0.018, h + 0.01), mats["house_shutter"])


def add_front_door(prefix, loc, w, h, mats):
    """Paneled front entry door with white casing, top glass lite, brass knob, and warm porch lantern."""
    x, y, z = loc
    add_box(f"{prefix}_casing_t", (x, y - 0.022, z + h * 0.5 + 0.02), (w + 0.075, 0.044, 0.036), mats["house_trim"])
    add_box(f"{prefix}_casing_l", (x - w * 0.5 - 0.018, y - 0.018, z), (0.034, 0.038, h + 0.02), mats["house_trim"])
    add_box(f"{prefix}_casing_r", (x + w * 0.5 + 0.018, y - 0.018, z), (0.034, 0.038, h + 0.02), mats["house_trim"])
    add_box(f"{prefix}_slab", (x, y - 0.014, z), (w, 0.026, h), mats["house_door"])
    # Upper door glass pane
    add_box(f"{prefix}_lite", (x, y - 0.028, z + h * 0.21), (w * 0.62, 0.01, h * 0.34), mats["house_window"])
    # Brass handle
    add_box(f"{prefix}_knob", (x + w * 0.34, y - 0.036, z - 0.02), (0.018, 0.024, 0.034), mats["house_brass"])
    # Warm glowing carriage sconce right beside the door
    add_box(f"{prefix}_sconce_mount", (x + w * 0.5 + 0.065, y - 0.025, z + h * 0.28), (0.034, 0.036, 0.055), mats["house_shutter"])
    add_box(f"{prefix}_sconce_glow", (x + w * 0.5 + 0.065, y - 0.045, z + h * 0.27), (0.028, 0.028, 0.044), mats["house_lantern"])


def add_porch_steps(prefix, x, y_front, z_deck, width, mats):
    steps = 3
    step_d = 0.058
    for i in range(steps):
        frac = (i + 1) / steps
        sh = z_deck * (1.0 - i / steps)
        sy = y_front - step_d * (i + 0.5)
        add_box(f"{prefix}_step_{i}", (x, sy, sh * 0.5), (width, step_d + 0.006, sh), mats["house_porch"])
    # Cheek walls / low brick stair rails
    for s in (-1, 1):
        add_box(
            f"{prefix}_cheek_{s}",
            (x + s * (width * 0.5 + 0.022), y_front - step_d * 1.45, z_deck * 0.45),
            (0.042, step_d * 3.0, z_deck * 0.9),
            mats["house_brick"],
        )


def apply_box_uvs(obj, scale=1.15):
    """Assigns clean, distortion-free world-space box UVs based on face normals so weathering maps tile naturally."""
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * scale, co.y * scale
            elif ax >= ay:
                u, v = co.y * scale, co.z * scale
            else:
                u, v = co.x * scale, co.z * scale
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(mesh)
    bm.free()


def merge_by_material():
    """Merges all meshes sharing the same material so each house has only ~8-11 draw calls."""
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    for obj in list(bpy.data.objects):
        if obj.type == "EMPTY":
            bpy.data.objects.remove(obj, do_unlink=True)

    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    groups = {}
    for obj in bpy.data.objects:
        if obj.type == "MESH" and obj.data.materials:
            key = obj.data.materials[0].name
            groups.setdefault(key, []).append(obj)

    for mat_name, objs in groups.items():
        if len(objs) <= 1:
            if objs:
                objs[0].name = mat_name
                apply_box_uvs(objs[0])
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        objs[0].name = mat_name
        apply_box_uvs(objs[0])


def export_glb(filename):
    merge_by_material()
    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_materials="EXPORT",
    )
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    tris = sum(len(o.data.polygons) for o in meshes)
    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"Exported {filename}: {len(meshes)} meshes, {tris} polys, {size_kb:.1f} KB")


def build_wisconsin_foursquare():
    """Classic 2-story Oshkosh American Foursquare with full porch, tapered columns, hip roof & front dormer."""
    clear_scene()
    mats = make_house_palette(
        siding_col=(0.91, 0.87, 0.78),  # Warm Midwest cream clapboard
        roof_col=(0.17, 0.20, 0.25),    # Architectural charcoal shingles
        shutter_col=(0.12, 0.24, 0.21), # Deep heritage forest green
        door_col=(0.36, 0.14, 0.10),    # Mahogany front door
    )

    body_w, body_d = 1.06, 0.92
    found_h = 0.14
    story_h = 0.72
    body_cy = 0.10  # Shift main cube slightly back so front porch sits cleanly at -Y

    # 1. Raised stone/brick foundation + water table ledge
    add_box("foundation", (0.0, body_cy, found_h * 0.5), (body_w + 0.02, body_d + 0.02, found_h), mats["house_brick"])
    add_box("water_table", (0.0, body_cy, found_h + 0.012), (body_w + 0.04, body_d + 0.04, 0.024), mats["house_trim"])

    # 2. Main 2-story Foursquare box + horizontal clapboard relief + corner trim boards
    add_box("main_body", (0.0, body_cy, found_h + story_h * 0.5), (body_w, body_d, story_h), mats["house_siding"], bevel=0.008)
    add_clapboard_bands("fs", (0.0, body_cy), found_h, found_h + story_h, body_w, body_d, mats["house_siding"])
    # Story belt course
    add_box("belt_trim", (0.0, body_cy, found_h + story_h * 0.49), (body_w + 0.026, body_d + 0.026, 0.022), mats["house_trim"])
    for cx in (-body_w * 0.5, body_w * 0.5):
        for cy in (body_cy - body_d * 0.5, body_cy + body_d * 0.5):
            add_box(f"corner_{cx:.2f}_{cy:.2f}", (cx, cy, found_h + story_h * 0.5), (0.036, 0.036, story_h), mats["house_trim"])

    # 3. Pyramidal hip roof with wide overhanging eaves & crisp white fascia + soffit
    roof_z = found_h + story_h
    add_box("eave_soffit", (0.0, body_cy, roof_z + 0.015), (body_w + 0.16, body_d + 0.16, 0.032), mats["house_trim"])
    add_hip_roof("main_hip_roof", (0.0, body_cy, roof_z + 0.028), body_w + 0.18, body_d + 0.18, 0.34, 0.16, mats["house_roof"])

    # 4. Centered front hipped attic dormer with triple window
    dorm_y = body_cy - body_d * 0.30
    dorm_z = roof_z + 0.145
    add_box("dormer_body", (0.0, dorm_y, dorm_z), (0.34, 0.24, 0.16), mats["house_siding"])
    add_hip_roof("dormer_roof", (0.0, dorm_y - 0.01, dorm_z + 0.08), 0.40, 0.28, 0.10, 0.04, mats["house_roof"])
    add_window("dormer_w", (0.0, dorm_y - 0.12, dorm_z - 0.005), 0.22, 0.10, "-Y", mats, shutters=False, mullions=(2, 0))

    # 5. Brick side chimney rising above roofline
    add_box("chimney_shaft", (body_w * 0.5 + 0.045, body_cy + 0.05, found_h + story_h * 0.65), (0.11, 0.14, story_h * 1.38), mats["house_brick"])
    add_box("chimney_cap", (body_w * 0.5 + 0.045, body_cy + 0.05, found_h + story_h * 1.34), (0.135, 0.165, 0.024), mats["house_stone"])

    # 6. Full-width covered front porch (-Y side) with brick piers, tapered Craftsman columns, railings & steps
    porch_d = 0.28
    porch_cy = body_cy - body_d * 0.5 - porch_d * 0.5
    porch_front_y = body_cy - body_d * 0.5 - porch_d
    deck_z = found_h + 0.01
    add_box("porch_skirt", (0.0, porch_cy, deck_z * 0.45), (body_w - 0.02, porch_d - 0.02, deck_z * 0.9), mats["house_brick"])
    add_box("porch_deck", (0.0, porch_cy, deck_z), (body_w + 0.02, porch_d + 0.02, 0.028), mats["house_porch"])

    porch_roof_z = found_h + story_h * 0.48
    add_box("porch_beam", (0.0, porch_front_y + 0.03, porch_roof_z - 0.015), (body_w + 0.02, 0.042, 0.05), mats["house_trim"])
    add_hip_roof("porch_roof", (0.0, porch_cy - 0.01, porch_roof_z + 0.005), body_w + 0.12, porch_d + 0.10, 0.11, body_w * 0.72, mats["house_roof"])

    col_xs = (-body_w * 0.45, -0.15, 0.15, body_w * 0.45)
    pier_h = 0.12
    col_h = porch_roof_z - deck_z - pier_h - 0.03
    for i, cx in enumerate(col_xs):
        add_box(f"pier_{i}", (cx, porch_front_y + 0.035, deck_z + pier_h * 0.5), (0.078, 0.078, pier_h), mats["house_brick"])
        add_box(f"pier_cap_{i}", (cx, porch_front_y + 0.035, deck_z + pier_h + 0.01), (0.092, 0.092, 0.018), mats["house_stone"])
        add_tapered_pillar(f"col_{i}", (cx, porch_front_y + 0.035, deck_z + pier_h + 0.018), 0.062, 0.046, col_h, mats["house_trim"])

    # Front porch railings (left and right of center opening) + side railings
    rail_z = deck_z + 0.115
    for side, rx in (("l", -0.31), ("r", 0.31)):
        add_box(f"rail_top_{side}", (rx, porch_front_y + 0.035, rail_z), (0.28, 0.022, 0.018), mats["house_trim"])
        add_box(f"rail_bot_{side}", (rx, porch_front_y + 0.035, deck_z + 0.03), (0.28, 0.018, 0.014), mats["house_trim"])
        for bi in range(6):
            bx = rx - 0.115 + bi * 0.046
            add_box(f"bal_{side}_{bi}", (bx, porch_front_y + 0.035, deck_z + 0.072), (0.012, 0.012, 0.085), mats["house_trim"])
    for side, sx in (("l", -body_w * 0.45), ("r", body_w * 0.45)):
        add_box(f"srail_top_{side}", (sx, porch_cy, rail_z), (0.022, porch_d - 0.05, 0.018), mats["house_trim"])
        add_box(f"srail_bot_{side}", (sx, porch_cy, deck_z + 0.03), (0.018, porch_d - 0.05, 0.014), mats["house_trim"])

    add_porch_steps("fs_steps", 0.0, porch_front_y, deck_z, 0.24, mats)

    # 7. Front door + double-hung mullioned windows on ALL 4 facades
    front_y = body_cy - body_d * 0.5
    back_y = body_cy + body_d * 0.5
    z1 = found_h + story_h * 0.24
    z2 = found_h + story_h * 0.75

    add_front_door("fs_door", (-0.16, front_y, deck_z + 0.155), 0.145, 0.28, mats)
    add_window("fs_f1_r", (0.22, front_y, z1 + 0.01), 0.22, 0.20, "-Y", mats, shutters=True, mullions=(2, 1))
    add_window("fs_f2_l", (-0.28, front_y, z2), 0.16, 0.20, "-Y", mats, shutters=True)
    add_window("fs_f2_c", (0.0, front_y, z2), 0.16, 0.20, "-Y", mats, shutters=False)
    add_window("fs_f2_r", (0.28, front_y, z2), 0.16, 0.20, "-Y", mats, shutters=True)

    # Side & back windows
    for sy in (body_cy - 0.22, body_cy + 0.22):
        add_window(f"fs_l1_{sy:.2f}", (-body_w * 0.5, sy, z1), 0.15, 0.19, "-X", mats, shutters=True)
        add_window(f"fs_l2_{sy:.2f}", (-body_w * 0.5, sy, z2), 0.15, 0.19, "-X", mats, shutters=True)
        if sy < body_cy:
            add_window(f"fs_r1_{sy:.2f}", (body_w * 0.5, sy, z1), 0.15, 0.19, "+X", mats, shutters=True)
            add_window(f"fs_r2_{sy:.2f}", (body_w * 0.5, sy, z2), 0.15, 0.19, "+X", mats, shutters=True)
    for bx in (-0.28, 0.28):
        add_window(f"fs_b1_{bx:.2f}", (bx, back_y, z1), 0.17, 0.19, "+Y", mats, shutters=False)
        add_window(f"fs_b2_{bx:.2f}", (bx, back_y, z2), 0.17, 0.19, "+Y", mats, shutters=False)

    export_glb("house_wi_foursquare.glb")


def build_wisconsin_craftsman():
    """Cozy 1.5-story Wisconsin Craftsman Bungalow with twin nested gables, timber knee braces & bay window."""
    clear_scene()
    mats = make_house_palette(
        siding_col=(0.68, 0.75, 0.67),  # Heritage Wisconsin sage green
        roof_col=(0.24, 0.19, 0.16),    # Weathered dark cedar/bark roof
        shutter_col=(0.22, 0.16, 0.12), # Espresso Craftsman trim accent
        door_col=(0.42, 0.22, 0.11),    # Warm oak Craftsman door
        brick_col=(0.48, 0.24, 0.17),
    )

    body_w, body_d = 1.08, 0.94
    found_h = 0.13
    wall_h = 0.42
    body_cy = 0.12

    # 1. Cobblestone/brick foundation + crisp sill
    add_box("foundation", (0.0, body_cy, found_h * 0.5), (body_w + 0.025, body_d + 0.025, found_h), mats["house_stone"])
    add_box("water_table", (0.0, body_cy, found_h + 0.012), (body_w + 0.04, body_d + 0.04, 0.024), mats["house_trim"])

    # 2. Main bungalow body + horizontal clapboard siding
    add_box("main_body", (0.0, body_cy, found_h + wall_h * 0.5), (body_w, body_d, wall_h), mats["house_siding"], bevel=0.008)
    add_clapboard_bands("cr", (0.0, body_cy), found_h, found_h + wall_h, body_w, body_d, mats["house_siding"], step=0.072)

    # 3. Broad low-pitched front-gabled main roof with wide eaves + decorative Craftsman knee braces!
    roof_z = found_h + wall_h
    roof_h = 0.34
    add_gable_roof("main_gable", (0.0, body_cy, roof_z), body_w + 0.22, body_d + 0.18, roof_h, True, mats["house_roof"], mats["house_trim"])
    # Front attic gable window
    front_y = body_cy - body_d * 0.5
    add_window("cr_attic", (0.0, front_y - 0.005, roof_z + 0.125), 0.24, 0.11, "-Y", mats, shutters=False, mullions=(2, 0))

    # Decorative triangular Craftsman knee braces under front gable eaves
    for side in (-1, 1):
        add_box(
            f"brace_front_{side}",
            (side * (body_w * 0.36), front_y - 0.045, roof_z + 0.10),
            (0.032, 0.075, 0.11),
            mats["house_trim"],
            rot=(0.0, side * 0.55, 0.0),
        )
    # Side roof shed dormer for authentic 1.5-story bungalow profile
    add_box("side_dormer", (-body_w * 0.22, body_cy + 0.02, roof_z + 0.15), (0.34, 0.42, 0.15), mats["house_siding"])
    add_box("side_dormer_roof", (-body_w * 0.24, body_cy + 0.02, roof_z + 0.23), (0.40, 0.48, 0.028), mats["house_roof"], rot=(0.0, -0.18, 0.0))

    # 4. Nested front-gabled Craftsman veranda (-Y) with chunky tapered pillars on brick piers
    porch_d = 0.31
    porch_w = body_w * 0.96
    porch_cy = front_y - porch_d * 0.5
    porch_front_y = front_y - porch_d
    deck_z = found_h + 0.01
    add_box("porch_base", (0.0, porch_cy, deck_z * 0.46), (porch_w - 0.02, porch_d - 0.02, deck_z * 0.92), mats["house_stone"])
    add_box("porch_deck", (0.0, porch_cy, deck_z), (porch_w + 0.02, porch_d + 0.02, 0.028), mats["house_porch"])

    porch_roof_z = found_h + wall_h * 0.86
    add_box("porch_beam", (0.0, porch_front_y + 0.035, porch_roof_z - 0.015), (porch_w + 0.02, 0.05, 0.055), mats["house_trim"])
    add_gable_roof("porch_gable", (0.0, porch_cy - 0.01, porch_roof_z), porch_w + 0.16, porch_d + 0.12, 0.19, True, mats["house_roof"], mats["house_trim"])
    # Porch gable vent louver
    add_box("porch_vent", (0.0, porch_front_y - 0.035, porch_roof_z + 0.085), (0.14, 0.02, 0.065), mats["house_shutter"])

    pier_h = 0.14
    col_h = porch_roof_z - deck_z - pier_h - 0.035
    for i, cx in enumerate((-porch_w * 0.44, -0.14, 0.14, porch_w * 0.44)):
        add_box(f"cr_pier_{i}", (cx, porch_front_y + 0.04, deck_z + pier_h * 0.5), (0.095, 0.095, pier_h), mats["house_brick"])
        add_box(f"cr_cap_{i}", (cx, porch_front_y + 0.04, deck_z + pier_h + 0.012), (0.112, 0.112, 0.022), mats["house_stone"])
        add_tapered_pillar(f"cr_col_{i}", (cx, porch_front_y + 0.04, deck_z + pier_h + 0.022), 0.072, 0.050, col_h, mats["house_trim"])

    # Low solid Craftsman half-wall railings flanking center steps
    for side, rx in (("l", -0.31), ("r", 0.31)):
        add_box(f"cr_wall_{side}", (rx, porch_front_y + 0.04, deck_z + 0.065), (0.26, 0.048, 0.12), mats["house_siding"])
        add_box(f"cr_wallcap_{side}", (rx, porch_front_y + 0.04, deck_z + 0.13), (0.27, 0.064, 0.018), mats["house_trim"])
    add_porch_steps("cr_steps", 0.0, porch_front_y, deck_z, 0.24, mats)

    # 5. Side bay window (left -X) + tapered brick chimney (right +X)
    add_box("bay_box", (-body_w * 0.5 - 0.055, body_cy - 0.05, found_h + wall_h * 0.48), (0.11, 0.36, wall_h * 0.76), mats["house_siding"])
    add_box("bay_roof", (-body_w * 0.5 - 0.06, body_cy - 0.05, found_h + wall_h * 0.88), (0.14, 0.40, 0.03), mats["house_roof"], rot=(0.0, -0.22, 0.0))
    add_window("bay_w", (-body_w * 0.5 - 0.11, body_cy - 0.05, found_h + wall_h * 0.50), 0.24, 0.19, "-X", mats, shutters=False, mullions=(2, 1))

    add_box("cr_chimney_base", (body_w * 0.5 + 0.05, body_cy + 0.04, found_h + wall_h * 0.45), (0.13, 0.18, wall_h * 0.92), mats["house_brick"])
    add_box("cr_chimney_top", (body_w * 0.5 + 0.05, body_cy + 0.04, found_h + wall_h + 0.22), (0.10, 0.14, 0.46), mats["house_brick"])
    add_box("cr_chimney_cap", (body_w * 0.5 + 0.05, body_cy + 0.04, found_h + wall_h + 0.46), (0.125, 0.165, 0.024), mats["house_stone"])

    # 6. Front door + Craftsman picture window + rear/side windows
    z1 = found_h + wall_h * 0.50
    add_front_door("cr_door", (-0.17, front_y, deck_z + 0.145), 0.145, 0.265, mats)
    add_window("cr_pic", (0.20, front_y, z1 + 0.01), 0.27, 0.20, "-Y", mats, shutters=False, mullions=(2, 1))
    add_window("cr_r1", (body_w * 0.5, body_cy - 0.22, z1), 0.16, 0.18, "+X", mats, shutters=True)
    add_window("cr_b1", (-0.26, body_cy + body_d * 0.5, z1), 0.18, 0.18, "+Y", mats, shutters=False)
    add_window("cr_b2", (0.26, body_cy + body_d * 0.5, z1), 0.18, 0.18, "+Y", mats, shutters=False)

    export_glb("house_wi_craftsman.glb")


def build_wisconsin_colonial():
    """Symmetrical 2-story Midwest Gabled Colonial with classical portico, shutters & side sunroom wing."""
    clear_scene()
    mats = make_house_palette(
        siding_col=(0.76, 0.82, 0.87),  # Historic Lake Winnebago slate blue-grey
        roof_col=(0.15, 0.17, 0.22),    # Slate charcoal roof
        shutter_col=(0.11, 0.15, 0.23), # Deep navy louvered shutters
        door_col=(0.56, 0.13, 0.14),    # Classic crimson colonial door
    )

    body_w, body_d = 1.04, 0.74
    found_h = 0.13
    story_h = 0.70
    body_cx, body_cy = -0.10, 0.06

    # 1. Main 2-story Colonial box + side 1-story sunroom wing (+X)
    add_box("foundation", (body_cx, body_cy, found_h * 0.5), (body_w + 0.02, body_d + 0.02, found_h), mats["house_brick"])
    add_box("main_body", (body_cx, body_cy, found_h + story_h * 0.5), (body_w, body_d, story_h), mats["house_siding"], bevel=0.008)
    add_clapboard_bands("co", (body_cx, body_cy), found_h, found_h + story_h, body_w, body_d, mats["house_siding"])
    for cx in (body_cx - body_w * 0.5, body_cx + body_w * 0.5):
        for cy in (body_cy - body_d * 0.5, body_cy + body_d * 0.5):
            add_box(f"co_corner_{cx:.2f}_{cy:.2f}", (cx, cy, found_h + story_h * 0.5), (0.036, 0.036, story_h), mats["house_trim"])

    # Side sunroom / attached parlor wing (+X)
    wing_w, wing_d, wing_h = 0.30, 0.58, 0.35
    wing_cx = body_cx + body_w * 0.5 + wing_w * 0.5 - 0.01
    add_box("wing_found", (wing_cx, body_cy + 0.02, found_h * 0.5), (wing_w + 0.01, wing_d + 0.01, found_h), mats["house_brick"])
    add_box("wing_body", (wing_cx, body_cy + 0.02, found_h + wing_h * 0.5), (wing_w, wing_d, wing_h), mats["house_siding"])
    add_hip_roof("wing_roof", (wing_cx + 0.02, body_cy + 0.02, found_h + wing_h), wing_w + 0.08, wing_d + 0.10, 0.11, 0.08, mats["house_roof"])
    add_window("wing_wf", (wing_cx + 0.01, body_cy + 0.02 - wing_d * 0.5, found_h + wing_h * 0.52), 0.18, 0.18, "-Y", mats, shutters=False, mullions=(2, 1))
    add_window("wing_ws", (wing_cx + wing_w * 0.5, body_cy + 0.02, found_h + wing_h * 0.52), 0.28, 0.18, "+X", mats, shutters=False, mullions=(2, 1))

    # 2. Classic side-gabled roof (ridge along X) with crisp cornice & end brick chimney
    roof_z = found_h + story_h
    add_box("co_cornice", (body_cx, body_cy, roof_z + 0.012), (body_w + 0.10, body_d + 0.12, 0.028), mats["house_trim"])
    add_gable_roof("co_roof", (body_cx, body_cy, roof_z + 0.022), body_w + 0.12, body_d + 0.14, 0.32, False, mats["house_roof"], mats["house_trim"])

    add_box("co_chimney", (body_cx - body_w * 0.5 - 0.045, body_cy, found_h + story_h * 0.72), (0.11, 0.16, story_h * 1.44), mats["house_brick"])
    add_box("co_chim_cap", (body_cx - body_w * 0.5 - 0.045, body_cy, found_h + story_h * 1.45), (0.135, 0.185, 0.024), mats["house_stone"])

    # 3. Classical columned front entry portico with triangular pediment + brick stoop
    front_y = body_cy - body_d * 0.5
    port_d = 0.22
    port_w = 0.36
    deck_z = found_h + 0.01
    add_box("port_stoop", (body_cx, front_y - port_d * 0.5, deck_z * 0.5), (port_w, port_d, deck_z), mats["house_brick"])
    add_box("port_slab", (body_cx, front_y - port_d * 0.5, deck_z + 0.01), (port_w + 0.03, port_d + 0.03, 0.022), mats["house_stone"])
    port_top_z = found_h + story_h * 0.47
    col_h = port_top_z - deck_z - 0.03
    for s in (-1, 1):
        cx = body_cx + s * (port_w * 0.42)
        add_cylinder(f"port_col_{s}", (cx, front_y - port_d + 0.04, deck_z + 0.02 + col_h * 0.5), 0.028, 0.024, col_h, 12, mats["house_trim"])
        add_box(f"port_base_{s}", (cx, front_y - port_d + 0.04, deck_z + 0.032), (0.068, 0.068, 0.024), mats["house_trim"])
        add_box(f"port_cap_{s}", (cx, front_y - port_d + 0.04, port_top_z - 0.012), (0.068, 0.068, 0.024), mats["house_trim"])
    add_box("port_entab", (body_cx, front_y - port_d * 0.5, port_top_z + 0.01), (port_w + 0.04, port_d + 0.04, 0.036), mats["house_trim"])
    add_gable_roof("port_pediment", (body_cx, front_y - port_d * 0.5 - 0.01, port_top_z + 0.026), port_w + 0.10, port_d + 0.08, 0.13, True, mats["house_roof"], mats["house_trim"])
    add_porch_steps("co_steps", body_cx, front_y - port_d, deck_z, 0.24, mats)

    # 4. Symmetrical 5-bay Colonial windows + front door
    z1 = found_h + story_h * 0.24
    z2 = found_h + story_h * 0.74
    add_front_door("co_door", (body_cx, front_y, deck_z + 0.15), 0.145, 0.27, mats)
    for ox in (-0.33, 0.33):
        add_window(f"co_f1_{ox:.2f}", (body_cx + ox, front_y, z1), 0.155, 0.195, "-Y", mats, shutters=True, mullions=(1, 2))
    for ox in (-0.33, 0.0, 0.33):
        add_window(f"co_f2_{ox:.2f}", (body_cx + ox, front_y, z2), 0.155, 0.195, "-Y", mats, shutters=True, mullions=(1, 2))
    # Rear & gable windows
    back_y = body_cy + body_d * 0.5
    for ox in (-0.30, 0.0, 0.30):
        add_window(f"co_b1_{ox:.2f}", (body_cx + ox, back_y, z1), 0.15, 0.19, "+Y", mats, shutters=False)
        add_window(f"co_b2_{ox:.2f}", (body_cx + ox, back_y, z2), 0.15, 0.19, "+Y", mats, shutters=False)
    add_window("co_gable_r", (body_cx + body_w * 0.5, body_cy, z2), 0.15, 0.19, "+X", mats, shutters=True)
    add_window("co_gable_l", (body_cx - body_w * 0.5, body_cy - 0.18, z2), 0.14, 0.18, "-X", mats, shutters=True)

    export_glb("house_wi_colonial.glb")


def build_wisconsin_ranch(flat_roof=False):
    """
    Authentic 1950s-60s Oshkosh Mid-Century Brick Ranch with wide picture window,
    planter box, recessed cedar entry alcove & full car-sized attached brick garage.
    Supports both classic low-pitched hip roof and modernist overhanging flat roof.
    """
    clear_scene()
    mats = make_house_palette(
        siding_col=(0.68, 0.56, 0.43),  # Warm cedar vertical accent paneling inside entry alcove
        roof_col=(0.24, 0.25, 0.28),    # Mid-century weathered charcoal-gray shingle / gravel roof
        shutter_col=(0.14, 0.17, 0.21), # Crisp charcoal shutters & wrought-iron porch trellis
        door_col=(0.16, 0.36, 0.38),    # Classic mid-century teal/spruce front door
        brick_col=(0.60, 0.30, 0.23),   # Warm Wisconsin clay brick
    )

    found_h = 0.08
    wall_h = 0.42
    roof_z = found_h + wall_h  # 0.50 (calibrated to ~36-38 world units eave height!)

    # 1. Three interlocking low-slung single-story wings forming a recessed front entry alcove:
    #    - Left Living/Bedroom Wing (-X): x in [-0.74, -0.08], y in [-0.40, +0.44]
    #    - Center Recessed Entry/Hall Wing: x in [-0.08, +0.24], y in [-0.24, +0.44]
    #    - Right Attached Brick Garage (+X, aligns with driveway): x in [+0.24, +0.74], y in [-0.42, +0.40]
    add_box("ranch_found_l", (-0.41, 0.02, found_h * 0.5), (0.68, 0.86, found_h), mats["house_stone"])
    add_box("ranch_found_c", (0.08, 0.10, found_h * 0.5), (0.34, 0.70, found_h), mats["house_stone"])
    add_box("ranch_found_g", (0.49, -0.01, found_h * 0.5), (0.52, 0.84, found_h), mats["house_stone"])

    # Main brick volumes
    add_box("ranch_body_l", (-0.41, 0.02, found_h + wall_h * 0.5), (0.66, 0.84, wall_h), mats["house_brick"], bevel=0.006)
    add_box("ranch_body_c", (0.08, 0.10, found_h + wall_h * 0.5), (0.32, 0.68, wall_h), mats["house_brick"], bevel=0.006)
    add_box("ranch_body_g", (0.49, -0.01, found_h + wall_h * 0.5), (0.50, 0.82, wall_h), mats["house_brick"], bevel=0.006)

    # Limestone water-table ledge along foundation top
    add_box("ranch_wt_l", (-0.41, 0.02, found_h + 0.008), (0.685, 0.865, 0.020), mats["house_stone"])
    add_box("ranch_wt_g", (0.49, -0.01, found_h + 0.008), (0.525, 0.845, 0.020), mats["house_stone"])

    # Subtle horizontal brick course relief bands for crisp mid-century shadow lines
    for bz in (found_h + 0.11, found_h + 0.23, found_h + 0.35):
        add_box(f"ranch_band_l_{bz:.2f}", (-0.41, 0.02, bz), (0.672, 0.852, 0.014), mats["house_brick"])
        add_box(f"ranch_band_g_{bz:.2f}", (0.49, -0.01, bz), (0.512, 0.832, 0.014), mats["house_brick"])

    # Warm vertical cedar board-and-batten accent wall inside the recessed entry alcove
    add_box("ranch_alcove_panel", (0.08, -0.242, found_h + wall_h * 0.5), (0.32, 0.018, wall_h - 0.01), mats["house_siding"])
    for bx in (-0.06, -0.02, 0.02, 0.06, 0.10, 0.14, 0.18, 0.22):
        add_box(f"ranch_batten_{bx:.2f}", (bx, -0.252, found_h + wall_h * 0.5), (0.010, 0.010, wall_h - 0.02), mats["house_siding"])

    # 2. Recessed Concrete Entry Stoop, Front Steps, Mid-Century Porch Post & Calibrated Front Door
    add_box("ranch_stoop", (0.08, -0.33, found_h * 0.52), (0.34, 0.19, found_h * 1.04), mats["house_stone"])
    add_box("ranch_step_1", (0.08, -0.455, found_h * 0.33), (0.28, 0.072, found_h * 0.66), mats["house_stone"])
    add_box("ranch_step_2", (0.08, -0.520, found_h * 0.16), (0.28, 0.068, found_h * 0.32), mats["house_stone"])

    post_h = roof_z - found_h
    if flat_roof:
        # Sleek modernist twin steel entry columns
        for px in (-0.055, -0.015):
            add_box(f"ranch_post_{px:.3f}", (px, -0.395, found_h + post_h * 0.5), (0.016, 0.016, post_h), mats["house_shutter"])
    else:
        # Signature 1950s wrought-iron decorative porch corner trellis at alcove edge
        for px in (-0.055, 0.005):
            add_box(f"ranch_iron_v_{px:.3f}", (px, -0.395, found_h + post_h * 0.5), (0.012, 0.012, post_h), mats["house_shutter"])
        for pz_i in range(4):
            pz = found_h + 0.065 + pz_i * 0.095
            add_box(f"ranch_iron_h_{pz_i}", (-0.025, -0.395, pz), (0.064, 0.010, 0.010), mats["house_shutter"])

    # Calibrated human-scale front door (~24 world units tall!) + warm sconce
    add_front_door("ranch_door", (0.09, -0.246, found_h + 0.165), 0.145, 0.315, mats)

    # 3. Signature Wide Mid-Century Living Room Picture Window + Built-In Brick Planter Box
    if flat_roof:
        # Modernist tall living-room window wall + slim upper clerestory panes
        add_window("ranch_pic", (-0.41, -0.40, found_h + 0.22), 0.48, 0.25, "-Y", mats, shutters=False, mullions=(2, 1))
        add_window("ranch_clere", (-0.41, -0.40, found_h + 0.375), 0.48, 0.055, "-Y", mats, shutters=False, mullions=(3, 0))
    else:
        add_window("ranch_pic", (-0.41, -0.40, found_h + 0.225), 0.42, 0.22, "-Y", mats, shutters=True, mullions=(2, 0))
    add_box("ranch_planter_body", (-0.41, -0.462, 0.062), (0.50, 0.125, 0.124), mats["house_brick"])
    add_box("ranch_planter_cap", (-0.41, -0.462, 0.130), (0.525, 0.145, 0.018), mats["house_stone"])
    add_box("ranch_planter_soil", (-0.41, -0.462, 0.124), (0.45, 0.085, 0.022), mats["house_porch"])

    # 4. Full Car-Sized Attached Garage Overhead Door (+X driveway side) with Top Glass Lites
    gar_cx = 0.49
    gar_fy = -0.42
    gar_w, gar_h = 0.38, 0.33
    gar_cz = 0.012 + gar_h * 0.5
    add_box("ranch_gar_frame_t", (gar_cx, gar_fy - 0.014, 0.012 + gar_h + 0.016), (gar_w + 0.06, 0.034, 0.032), mats["house_trim"])
    add_box("ranch_gar_frame_l", (gar_cx - gar_w * 0.5 - 0.016, gar_fy - 0.014, gar_cz), (0.032, 0.034, gar_h + 0.01), mats["house_trim"])
    add_box("ranch_gar_frame_r", (gar_cx + gar_w * 0.5 + 0.016, gar_fy - 0.014, gar_cz), (0.032, 0.034, gar_h + 0.01), mats["house_trim"])
    add_box("ranch_gar_door", (gar_cx, gar_fy - 0.006, gar_cz), (gar_w, 0.022, gar_h), mats["house_trim"])
    for gz in (0.09, 0.17, 0.25):
        add_box(f"ranch_gar_rail_{gz:.2f}", (gar_cx, gar_fy - 0.018, gz), (gar_w - 0.018, 0.008, 0.011), mats["house_stone"])
    for gi in range(4):
        gx = gar_cx - gar_w * 0.36 + gi * (gar_w * 0.24)
        add_box(f"ranch_gar_lite_{gi}", (gx, gar_fy - 0.019, 0.302), (0.068, 0.008, 0.048), mats["house_window"])
    # Exterior garage coach sconce
    add_box("ranch_gar_sconce_m", (gar_cx - gar_w * 0.5 - 0.044, gar_fy - 0.018, 0.305), (0.028, 0.030, 0.048), mats["house_shutter"])
    add_box("ranch_gar_sconce_g", (gar_cx - gar_w * 0.5 - 0.044, gar_fy - 0.034, 0.298), (0.022, 0.022, 0.038), mats["house_lantern"])

    # 5. Roof: Either Classic Low-Pitched Hip Roof OR Modernist Overhanging Flat Roof
    if flat_roof:
        # Deep mid-century flat overhanging fascia slab + recessed tar/gravel roof deck + exposed timber beams
        add_box("ranch_flat_fascia", (0.0, 0.01, roof_z + 0.042), (1.68, 1.08, 0.084), mats["house_trim"])
        add_box("ranch_flat_coping", (0.0, 0.01, roof_z + 0.088), (1.70, 1.10, 0.016), mats["house_shutter"])
        add_box("ranch_flat_deck", (0.0, 0.01, roof_z + 0.092), (1.62, 1.02, 0.018), mats["house_roof"])
        # Exposed architectural mid-century beams beneath front & rear overhangs
        for bi in range(7):
            bx = -0.66 + bi * 0.22
            add_box(f"ranch_beam_{bi}", (bx, 0.01, roof_z - 0.006), (0.028, 1.06, 0.024), mats["house_porch"])
        # Broad flat-topped brick fireplace chimney rising cleanly above the flat roof
        add_box("ranch_chimney", (-0.18, 0.10, roof_z + 0.115), (0.25, 0.15, 0.24), mats["house_brick"])
        add_box("ranch_chimney_cap", (-0.18, 0.10, roof_z + 0.242), (0.29, 0.19, 0.026), mats["house_stone"])
    else:
        add_box("ranch_soffit", (0.0, 0.01, roof_z + 0.016), (1.64, 1.02, 0.032), mats["house_trim"])
        add_hip_roof("ranch_roof", (0.0, 0.01, roof_z + 0.030), 1.66, 1.04, 0.22, 0.68, mats["house_roof"])
        add_box("ranch_chimney", (-0.18, 0.12, roof_z + 0.17), (0.24, 0.15, 0.34), mats["house_brick"])
        add_box("ranch_chimney_cap", (-0.18, 0.12, roof_z + 0.348), (0.28, 0.19, 0.026), mats["house_stone"])

    # 6. High Horizontal Mid-Century Bedroom & Rear Slider Windows
    high_z = found_h + 0.265
    add_window("ranch_sl1", (-0.74, -0.14, high_z), 0.23, 0.14, "-X", mats, shutters=False, mullions=(1, 0))
    add_window("ranch_sl2", (-0.74, 0.22, high_z), 0.23, 0.14, "-X", mats, shutters=False, mullions=(1, 0))
    add_window("ranch_sr1", (0.74, 0.05, high_z + 0.01), 0.21, 0.12, "+X", mats, shutters=False, mullions=(1, 0))
    add_window("ranch_b1", (-0.42, 0.44, found_h + 0.22), 0.32, 0.18, "+Y", mats, shutters=False, mullions=(2, 0))
    add_window("ranch_b2", (0.06, 0.44, high_z), 0.24, 0.14, "+Y", mats, shutters=False, mullions=(1, 0))

    export_glb("house_wi_ranch_flat.glb" if flat_roof else "house_wi_ranch.glb")


def build_detached_garage():
    """Classic Midwest detached 1.5-car residential garage matching parent house siding, roof, trim & wear."""
    clear_scene()
    mats = make_house_palette(
        siding_col=(0.90, 0.87, 0.80),
        roof_col=(0.20, 0.23, 0.28),
        shutter_col=(0.15, 0.18, 0.22),
        door_col=(0.35, 0.18, 0.14),
    )

    w, d = 0.56, 0.72
    found_h = 0.045
    wall_h = 0.365
    roof_z = found_h + wall_h  # 0.41

    # Concrete slab & foundation curb
    add_box("gar_slab", (0.0, 0.0, found_h * 0.5), (w + 0.03, d + 0.04, found_h), mats["house_stone"])
    # Main clapboard garage walls + corner trim boards
    add_box("gar_body", (0.0, 0.0, found_h + wall_h * 0.5), (w, d, wall_h), mats["house_siding"], bevel=0.005)
    add_clapboard_bands("gar", (0.0, 0.0), found_h, roof_z, w, d, mats["house_siding"], step=0.075)
    for cx in (-w * 0.5, w * 0.5):
        for cy in (-d * 0.5, d * 0.5):
            add_box(f"gar_corner_{cx:.2f}_{cy:.2f}", (cx, cy, found_h + wall_h * 0.5), (0.028, 0.028, wall_h), mats["house_trim"])

    # Overhanging gable roof (front-facing gable ridge along Y)
    add_box("gar_eave", (0.0, 0.0, roof_z + 0.012), (w + 0.09, d + 0.10, 0.024), mats["house_trim"])
    add_gable_roof("gar_roof", (0.0, 0.0, roof_z + 0.022), w + 0.11, d + 0.12, 0.185, True, mats["house_roof"], mats["house_trim"])

    # Front overhead paneled garage door (-Y face -> +Z toward driveway)
    fy = -d * 0.5
    dw, dh = 0.42, 0.315
    dcz = 0.012 + dh * 0.5
    add_box("gar_df_t", (0.0, fy - 0.014, 0.012 + dh + 0.015), (dw + 0.055, 0.030, 0.028), mats["house_trim"])
    add_box("gar_df_l", (-dw * 0.5 - 0.014, fy - 0.014, dcz), (0.028, 0.030, dh + 0.01), mats["house_trim"])
    add_box("gar_df_r", (dw * 0.5 + 0.014, fy - 0.014, dcz), (0.028, 0.030, dh + 0.01), mats["house_trim"])
    add_box("gar_door_panel", (0.0, fy - 0.006, dcz), (dw, 0.020, dh), mats["house_trim"])
    for gz in (0.085, 0.160, 0.235):
        add_box(f"gar_rail_{gz:.2f}", (0.0, fy - 0.017, gz), (dw - 0.016, 0.008, 0.010), mats["house_stone"])
    for gi in range(4):
        gx = -dw * 0.36 + gi * (dw * 0.24)
        add_box(f"gar_lite_{gi}", (gx, fy - 0.018, 0.285), (0.072, 0.008, 0.044), mats["house_window"])
    # Coach light right beside the garage door
    add_box("gar_sconce_m", (-dw * 0.5 - 0.042, fy - 0.018, 0.295), (0.024, 0.026, 0.042), mats["house_shutter"])
    add_box("gar_sconce_g", (-dw * 0.5 - 0.042, fy - 0.032, 0.288), (0.020, 0.020, 0.034), mats["house_lantern"])

    # Side yard walk-in service door & workshop window (-X face toward house)
    add_box("gar_side_door", (-w * 0.5 - 0.010, -0.10, found_h + 0.145), (0.022, 0.135, 0.275), mats["house_door"])
    add_box("gar_side_df", (-w * 0.5 - 0.014, -0.10, found_h + 0.295), (0.028, 0.175, 0.024), mats["house_trim"])
    add_window("gar_side_win", (-w * 0.5, 0.16, found_h + 0.21), 0.15, 0.13, "-X", mats, shutters=False, mullions=(1, 1))

    export_glb("garage_wi_detached.glb")


if __name__ == "__main__":
    build_wisconsin_foursquare()
    build_wisconsin_craftsman()
    build_wisconsin_colonial()
    build_wisconsin_ranch(flat_roof=False)
    build_wisconsin_ranch(flat_roof=True)
    build_detached_garage()
    print("All Wisconsin homes + flat/pitched ranches + detached garage generated successfully!")


