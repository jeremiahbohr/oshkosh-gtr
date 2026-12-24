"""
Generate 6 sculpted mid-poly Blender 4.0 architectural landmarks for the Titletown District
in Lambeau (Oshkosh GTR) and export them as clean glTF 2.0 (.glb) files with box UVs.

Models exported to `public/models/titletown/`:
  1. titletown_ariens_hill.glb  — Curved 46-ft snow tubing slope + `46 Below` timber/glass lodge + stairs
  2. titletown_hyvee_plaza.glb  — Brick & timber Skate/Tube Admissions Pavilion + Beer Garden pergola & fire pits
  3. titletown_playground.glb   — Play 60 Swiss-cheese walls, curved football arches & smooth S-curve Speed Slide
  4. titletown_lodge_kohler.glb — 4-story limestone & bronze boutique hotel with porte-cochere & balconies
  5. titletown_hinterland.glb   — Industrial brick/timber craft brewery with sawtooth roof & copper kettles
  6. titletown_townhomes.glb    — Modern 3-story black-and-white gabled TitletownHomes row with balconies

Coordinate convention:
  Blender Z-up, front facing -Y  -->  glTF Y-up, front facing +Z (south).

Run:
  blender --background --python scripts/blender/generate_titletown_assets.py
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector

OUT_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "public", "models", "titletown")
)
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, base_color, roughness=0.72, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and emission_strength > 0.0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_titletown_palette():
    return {
        "tt_wood": make_mat("tt_wood", (0.24, 0.16, 0.11), roughness=0.78),
        "tt_cedar": make_mat("tt_cedar", (0.58, 0.36, 0.20), roughness=0.74),
        "tt_limestone": make_mat("tt_limestone", (0.82, 0.79, 0.72), roughness=0.84),
        "tt_brick": make_mat("tt_brick", (0.54, 0.24, 0.18), roughness=0.86),
        "tt_white": make_mat("tt_white", (0.91, 0.91, 0.90), roughness=0.58),
        "tt_slate": make_mat("tt_slate", (0.20, 0.23, 0.28), roughness=0.55, metallic=0.18),
        "tt_steel": make_mat("tt_steel", (0.14, 0.16, 0.20), roughness=0.38, metallic=0.78),
        "tt_snow": make_mat("tt_snow", (0.94, 0.96, 0.99), roughness=0.68),
        "tt_snow_berm": make_mat("tt_snow_berm", (0.85, 0.90, 0.96), roughness=0.74),
        "tt_green": make_mat("tt_green", (0.09, 0.33, 0.18), roughness=0.52),
        "tt_gold": make_mat("tt_gold", (0.90, 0.70, 0.12), roughness=0.36, metallic=0.18),
        "tt_cheese": make_mat("tt_cheese", (0.93, 0.74, 0.18), roughness=0.52),
        "tt_cheese_hole": make_mat("tt_cheese_hole", (0.52, 0.36, 0.06), roughness=0.82),
        "tt_terracotta": make_mat("tt_terracotta", (0.64, 0.24, 0.20), roughness=0.78),
        "tt_rubber_dark": make_mat("tt_rubber_dark", (0.14, 0.16, 0.19), roughness=0.84),
        "tt_chrome": make_mat("tt_chrome", (0.82, 0.85, 0.88), roughness=0.18, metallic=0.92),
        "tt_foliage": make_mat("tt_foliage", (0.14, 0.36, 0.16), roughness=0.76),
        "tt_copper": make_mat("tt_copper", (0.76, 0.42, 0.22), roughness=0.24, metallic=0.92),
        "tt_window_warm": make_mat(
            "tt_window_warm",
            (0.16, 0.26, 0.38),
            roughness=0.12,
            metallic=0.22,
            emission=(1.0, 0.84, 0.50),
            emission_strength=0.45,
        ),
        "tt_warm_glow": make_mat(
            "tt_warm_glow",
            (1.0, 0.92, 0.65),
            roughness=0.2,
            emission=(1.0, 0.85, 0.45),
            emission_strength=2.2,
        ),
        "tt_fire_glow": make_mat(
            "tt_fire_glow",
            (1.0, 0.52, 0.14),
            roughness=0.3,
            emission=(1.0, 0.45, 0.08),
            emission_strength=2.6,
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
            bm, geom=list(bm.edges), offset=bevel, segments=2, affect="EDGES", clamp_overlap=True
        )
    bm.to_mesh(mesh)
    bm.free()
    obj.location = Vector(loc)
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    return obj


def add_cyl(name, loc, r1, r2, depth, segs, mat, rot=(0.0, 0.0, 0.0)):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth
    )
    bm.to_mesh(mesh)
    bm.free()
    obj.location = Vector(loc)
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def add_gable_roof(name, loc, w, d, h, ridge_along_y, mat):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    hw, hd = w * 0.5, d * 0.5
    b0 = bm.verts.new((-hw, -hd, 0.0))
    b1 = bm.verts.new((hw, -hd, 0.0))
    b2 = bm.verts.new((hw, hd, 0.0))
    b3 = bm.verts.new((-hw, hd, 0.0))
    if ridge_along_y:
        t0 = bm.verts.new((0.0, -hd, h))
        t1 = bm.verts.new((0.0, hd, h))
        bm.faces.new((b3, b2, b1, b0))
        bm.faces.new((b0, t0, t1, b3))
        bm.faces.new((b1, b2, t1, t0))
        bm.faces.new((b0, b1, t0))
        bm.faces.new((b2, b3, t1))
    else:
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
    return obj


def add_curtain_wall(prefix, loc, w, h, cols, rows, facing, frame_mat, glass_mat):
    """Architectural recessed multi-pane window curtain wall with crisp mullions."""
    rot_z = {"-Y": 0.0, "+Y": math.pi, "+X": math.pi * 0.5, "-X": -math.pi * 0.5}[facing]
    parent = bpy.data.objects.new(f"{prefix}_cw", None)
    bpy.context.collection.objects.link(parent)
    parent.location = Vector(loc)
    parent.rotation_euler = (0.0, 0.0, rot_z)

    def cbox(sub, l, s, m):
        o = add_box(f"{prefix}_{sub}", l, s, m)
        o.parent = parent
        return o

    cbox("glass", (0.0, -0.015, 0.0), (w, 0.025, h), glass_mat)
    ft = 0.032
    cbox("top", (0.0, -0.035, h * 0.5), (w + ft * 2, 0.06, ft), frame_mat)
    cbox("bot", (0.0, -0.035, -h * 0.5), (w + ft * 2, 0.06, ft), frame_mat)
    for ci in range(cols + 1):
        mx = -w * 0.5 + (w * ci) / max(1, cols)
        cbox(f"m_v_{ci}", (mx, -0.032, 0.0), (ft * 0.72, 0.055, h), frame_mat)
    for ri in range(1, rows):
        mz = -h * 0.5 + (h * ri) / max(1, rows)
        cbox(f"m_h_{ri}", (0.0, -0.032, mz), (w, 0.055, ft * 0.65), frame_mat)


def apply_box_uvs(obj, scale=1.0):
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


# ==============================================================================
# 1. ARIENS HILL & 46 BELOW ARCHITECTURAL WARMING LODGE
# ==============================================================================
def build_ariens_hill():
    """Curved snow-covered 3-lane tubing slope arching cleanly over the dark-wood/glass 46 Below lodge."""
    clear_scene()
    mats = make_titletown_palette()

    # Curve profile: y from +1.35 (north summit) down to -1.65 (south landing apron),
    # facing -Y (exports to +Z south toward Hy-Vee Plaza!)
    y_top = 1.25
    y_bot = -1.65
    top_z = 1.15
    slope_w = 2.15
    hw = slope_w * 0.5

    def profile_z(t):
        # Smooth architectural hump matching photo-3.jpg (flat crest, sweeping curved drop, smooth runout!)
        if t < 0.14:
            return top_z
        u = (t - 0.14) / 0.86
        return top_z * math.pow(1.0 - u, 1.65)

    # 1. Continuous lofted smooth snow deck + dark-wood structural hull underneath
    segs = 20
    snow_mesh = bpy.data.meshes.new("ariens_snow_loft")
    snow_obj = bpy.data.objects.new("ariens_snow_loft", snow_mesh)
    bpy.context.collection.objects.link(snow_obj)
    bm = bmesh.new()

    hull_mesh = bpy.data.meshes.new("ariens_hull_loft")
    hull_obj = bpy.data.objects.new("ariens_hull_loft", hull_mesh)
    bpy.context.collection.objects.link(hull_obj)
    bm_h = bmesh.new()

    snow_rings = []
    hull_rings = []
    for i in range(segs + 1):
        t = i / segs
        y = y_top + t * (y_bot - y_top)
        z = profile_z(t)
        # Snow blanket cross-section (top & bottom edges)
        v0 = bm.verts.new((-hw, y, z + 0.06))
        v1 = bm.verts.new((hw, y, z + 0.06))
        v2 = bm.verts.new((hw, y, max(0.0, z - 0.04)))
        v3 = bm.verts.new((-hw, y, max(0.0, z - 0.04)))
        snow_rings.append((v0, v1, v2, v3))

        # Architectural dark-wood lodge hull tucked underneath the curved roof
        zh = max(0.02, z - 0.03)
        h0 = bm_h.verts.new((-hw + 0.04, y, zh))
        h1 = bm_h.verts.new((hw - 0.04, y, zh))
        h2 = bm_h.verts.new((hw - 0.04, y, 0.0))
        h3 = bm_h.verts.new((-hw + 0.04, y, 0.0))
        hull_rings.append((h0, h1, h2, h3))

    for i in range(segs):
        a0, a1, a2, a3 = snow_rings[i]
        b0, b1, b2, b3 = snow_rings[i + 1]
        bm.faces.new((a0, a1, b1, b0))
        bm.faces.new((a1, a2, b2, b1))
        bm.faces.new((a2, a3, b3, b2))
        bm.faces.new((a3, a0, b0, b3))

        ha0, ha1, ha2, ha3 = hull_rings[i]
        hb0, hb1, hb2, hb3 = hull_rings[i + 1]
        bm_h.faces.new((ha0, ha1, hb1, hb0))
        bm_h.faces.new((ha1, ha2, hb2, hb1))
        bm_h.faces.new((ha2, ha3, hb3, hb2))
        bm_h.faces.new((ha3, ha0, hb0, hb3))

    # Cap ends
    bm.faces.new((snow_rings[0][3], snow_rings[0][2], snow_rings[0][1], snow_rings[0][0]))
    bm.faces.new((snow_rings[-1][0], snow_rings[-1][1], snow_rings[-1][2], snow_rings[-1][3]))
    bm_h.faces.new((hull_rings[0][3], hull_rings[0][2], hull_rings[0][1], hull_rings[0][0]))
    bm_h.faces.new((hull_rings[-1][0], hull_rings[-1][1], hull_rings[-1][2], hull_rings[-1][3]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(snow_mesh)
    bm.free()
    snow_obj.data.materials.append(mats["tt_snow"])
    for p in snow_obj.data.polygons:
        p.use_smooth = True

    bmesh.ops.recalc_face_normals(bm_h, faces=bm_h.faces)
    bm_h.to_mesh(hull_mesh)
    bm_h.free()
    hull_obj.data.materials.append(mats["tt_wood"])

    # 2. Raised Snow Lane Divider Berms (2 curved berms defining 3 tubing lanes)
    for bx in (-hw * 0.34, hw * 0.34):
        bm_b = bmesh.new()
        berm_rings = []
        for i in range(segs + 1):
            t = i / segs
            y = y_top + t * (y_bot - y_top)
            z = profile_z(t) + 0.055
            r0 = bm_b.verts.new((bx - 0.045, y, z))
            r1 = bm_b.verts.new((bx + 0.045, y, z))
            r2 = bm_b.verts.new((bx + 0.025, y, z + 0.055))
            r3 = bm_b.verts.new((bx - 0.025, y, z + 0.055))
            berm_rings.append((r0, r1, r2, r3))
        for i in range(segs):
            a0, a1, a2, a3 = berm_rings[i]
            b0, b1, b2, b3 = berm_rings[i + 1]
            bm_b.faces.new((a3, a2, b2, b3))
            bm_b.faces.new((a0, a3, b3, b0))
            bm_b.faces.new((a1, b1, b2, a2))
        bmesh.ops.recalc_face_normals(bm_b, faces=bm_b.faces)
        bm_mesh = bpy.data.meshes.new(f"berm_{bx:.2f}")
        bm_b.to_mesh(bm_mesh)
        bm_b.free()
        bo = bpy.data.objects.new(f"berm_{bx:.2f}", bm_mesh)
        bpy.context.collection.objects.link(bo)
        bo.data.materials.append(mats["tt_snow_berm"])

    # 3. 46 Below Warming Lodge East/North Architectural Wing with Panoramic Mullioned Glass!
    # Positioned cleanly east of the climb staircase channel (matching photo-3.jpg!)
    lodge_x = hw + 0.64
    add_box("lodge_wing", (lodge_x, y_top - 0.42, 0.50), (0.86, 1.38, 1.00), mats["tt_wood"], bevel=0.015)
    add_box("lodge_roof_cap", (lodge_x, y_top - 0.42, 1.02), (0.94, 1.46, 0.055), mats["tt_steel"])
    # Vertical architectural timber cladding slats on lodge east facade
    for sy_i in range(9):
        sy = y_top - 1.05 + sy_i * 0.16
        add_box(f"lodge_slat_{sy_i}", (lodge_x + 0.435, sy, 0.50), (0.022, 0.032, 0.96), mats["tt_cedar"])
    # Panoramic multi-pane glass curtain walls on east & south lodge faces!
    add_curtain_wall("lodge_win_e", (lodge_x + 0.44, y_top - 0.40, 0.54), 1.05, 0.54, 5, 2, "+X", mats["tt_steel"], mats["tt_window_warm"])
    add_curtain_wall("lodge_win_s", (lodge_x, y_top - 1.12, 0.42), 0.64, 0.46, 3, 2, "-Y", mats["tt_steel"], mats["tt_window_warm"])
    # Cantilevered warm-lit terrace canopy outside 46 Below
    add_box("lodge_canopy", (lodge_x, y_top - 1.24, 0.68), (0.84, 0.28, 0.04), mats["tt_steel"])
    add_box("lodge_glow", (lodge_x, y_top - 1.22, 0.65), (0.70, 0.04, 0.02), mats["tt_warm_glow"])

    # 4. Iconic Limestone Summit Box + Recessed Steel "ARIENS HILL" Parapet Framing!
    add_box("summit_stone", (0.0, y_top - 0.12, top_z + 0.17), (1.36, 0.58, 0.34), mats["tt_limestone"], bevel=0.012)
    add_box("summit_cedar", (0.0, y_top - 0.415, top_z + 0.17), (0.96, 0.025, 0.24), mats["tt_cedar"])
    add_box("summit_sign_box", (0.0, y_top - 0.12, top_z + 0.47), (1.28, 0.22, 0.28), mats["tt_steel"], bevel=0.008)
    add_box("summit_sign_rim", (0.0, y_top - 0.12, top_z + 0.62), (1.32, 0.25, 0.022), mats["tt_limestone"])

    # 5. Curved East-Flank Climb Staircase & Side Safety Netting Posts (photo-3.jpg!)
    for i in range(16):
        t = (i + 0.5) / 16.0
        y = y_top + t * (y_bot - y_top)
        z = profile_z(t)
        # Stair treads + solid under-support tucked cleanly in the channel between snow slope and lodge!
        add_box(f"stair_{i}", (hw + 0.10, y, z + 0.02), (0.20, 0.17, 0.03), mats["tt_steel"])
        if z > 0.08:
            add_box(f"stair_sup_{i}", (hw + 0.10, y, z * 0.5), (0.16, 0.15, z), mats["tt_wood"])
        # Safety netting stanchion posts along west & east hill flanks
        if i % 2 == 0:
            add_cyl(f"post_w_{i}", (-hw - 0.02, y, z + 0.13), 0.014, 0.014, 0.24, 6, mats["tt_steel"])
            add_cyl(f"post_e_{i}", (hw + 0.20, y, z + 0.13), 0.014, 0.014, 0.24, 6, mats["tt_steel"])

    export_glb("titletown_ariens_hill.glb")


# ==============================================================================
# 2. HY-VEE PLAZA ADMISSIONS PAVILION & LEINENKUGEL'S BEER GARDEN PERGOLA
# ==============================================================================
def build_hyvee_plaza_pavilion():
    """Warm brick & timber Skate/Tube Rental Lodge + adjacent Beer Garden pergola, fire pits & benches."""
    clear_scene()
    mats = make_titletown_palette()

    # 1. Brick & Timber Skate/Tube Admissions Lodge (left wing, x in [-1.15, -0.05])
    lx, ly = -0.58, 0.0
    lw, ld, lh = 1.12, 0.68, 0.48
    add_box("adm_found", (lx, ly, 0.04), (lw + 0.04, ld + 0.04, 0.08), mats["tt_limestone"])
    add_box("adm_body", (lx, ly, 0.08 + lh * 0.5), (lw, ld, lh), mats["tt_brick"], bevel=0.008)
    # Brick pilasters & limestone sill course
    for px in (-1.12, -0.76, -0.40, -0.04):
        add_box(f"adm_pil_{px:.2f}", (px, ly - ld * 0.5 - 0.015, 0.08 + lh * 0.5), (0.07, 0.04, lh), mats["tt_brick"])
    add_box("adm_sill", (lx, ly, 0.18), (lw + 0.04, ld + 0.04, 0.028), mats["tt_limestone"])
    # Warm glowing panoramic rental counter windows facing rink (-Y & +Y)
    add_curtain_wall("adm_wf", (lx, ly - ld * 0.5, 0.34), 0.90, 0.26, 4, 1, "-Y", mats["tt_steel"], mats["tt_window_warm"])
    add_curtain_wall("adm_wb", (lx, ly + ld * 0.5, 0.34), 0.90, 0.26, 4, 1, "+Y", mats["tt_steel"], mats["tt_window_warm"])
    # Deep architectural cantilevered metal roof with warm cedar soffit & exposed timber rafters
    add_box("adm_soffit", (lx, ly, 0.57), (lw + 0.26, ld + 0.26, 0.03), mats["tt_cedar"])
    add_gable_roof("adm_roof", (lx, ly, 0.585), lw + 0.30, ld + 0.30, 0.18, False, mats["tt_slate"])
    # Outdoor skate-lacing benches along front apron
    for bx in (-0.86, -0.30):
        add_box(f"bench_seat_{bx:.2f}", (bx, ly - ld * 0.5 - 0.14, 0.075), (0.28, 0.09, 0.025), mats["tt_cedar"])
        add_box(f"bench_l1_{bx:.2f}", (bx - 0.10, ly - ld * 0.5 - 0.14, 0.038), (0.024, 0.08, 0.075), mats["tt_steel"])
        add_box(f"bench_l2_{bx:.2f}", (bx + 0.10, ly - ld * 0.5 - 0.14, 0.038), (0.024, 0.08, 0.075), mats["tt_steel"])

    # 2. Adjacent Cozy Leinenkugel's Beer Garden Timber Pergola + Fire Pit + Picnic Tables (right wing, x in [0.15, 1.25])
    px_c = 0.72
    pw, pd, ph = 1.06, 0.72, 0.44
    add_box("bg_patio", (px_c, ly, 0.02), (pw + 0.10, pd + 0.10, 0.04), mats["tt_limestone"])
    # 6 heavy cedar pergola posts + main beams + overhead slatted rafters
    for gx in (px_c - pw * 0.46, px_c, px_c + pw * 0.46):
        for gy in (ly - pd * 0.44, ly + pd * 0.44):
            add_box(f"pg_post_{gx:.2f}_{gy:.2f}", (gx, gy, ph * 0.5 + 0.04), (0.055, 0.055, ph), mats["tt_wood"])
    for gy in (ly - pd * 0.44, ly + pd * 0.44):
        add_box(f"pg_beam_{gy:.2f}", (px_c, gy, ph + 0.055), (pw + 0.12, 0.065, 0.065), mats["tt_wood"])
    for ri in range(8):
        rx = px_c - pw * 0.48 + ri * (pw * 0.96 / 7)
        add_box(f"pg_raft_{ri}", (rx, ly, ph + 0.095), (0.032, pd + 0.14, 0.045), mats["tt_cedar"])
        # Warm twinkling pergola string-light bulbs hanging beneath rafters!
        for ly_b in (-0.20, 0.0, 0.20):
            add_cyl(f"bulb_{ri}_{ly_b:.2f}", (rx, ly + ly_b, ph + 0.055), 0.018, 0.018, 0.024, 6, mats["tt_warm_glow"])

    # Round Stone Fire Pit with glowing embers & stacked logs right in center of Beer Garden!
    add_cyl("fire_ring", (px_c, ly, 0.08), 0.18, 0.19, 0.10, 14, mats["tt_limestone"])
    add_cyl("fire_glow", (px_c, ly, 0.13), 0.12, 0.04, 0.12, 10, mats["tt_fire_glow"])
    # 2 Cozy Timber Picnic Tables flanking the fire pit
    for tx in (px_c - 0.34, px_c + 0.34):
        add_box(f"pt_top_{tx:.2f}", (tx, ly, 0.135), (0.20, 0.34, 0.025), mats["tt_cedar"])
        add_box(f"pt_b1_{tx:.2f}", (tx - 0.14, ly, 0.08), (0.06, 0.34, 0.022), mats["tt_cedar"])
        add_box(f"pt_b2_{tx:.2f}", (tx + 0.14, ly, 0.08), (0.06, 0.34, 0.022), mats["tt_cedar"])
        for ty in (-0.12, 0.12):
            add_box(f"pt_leg_{tx:.2f}_{ty:.2f}", (tx, ly + ty, 0.065), (0.28, 0.026, 0.12), mats["tt_wood"])

    export_glb("titletown_hyvee_plaza.glb")


# ==============================================================================
# 3. PLAY 60 / TITLETOWN PLAYGROUND & ARCHITECTURAL SPEED SLIDE TOWER
# ==============================================================================
def build_playground():
    """Photoreal Titletown Play 60 Playground: architectural Speed Slide tower (solid steel stringers,
    cantilevered cedar/slate canopy, stainless S-curve chute), real boolean-punched curved Swiss-cheese
    climbers + crawl tunnel + red rubber mounds, limestone amphitheater steps & planter wall,
    tackle-dummy pillars, curved wave-ramps, overhead yellow climber ladder, benches & plaza lamps."""
    clear_scene()
    mats = make_titletown_palette()

    # 1. MODERN ARCHITECTURAL PLAY 60 SPEED SLIDE TOWER (center x=0.0, y=0.32)
    tx, ty = 0.0, 0.32
    deck_z = 0.64
    tw = 0.46
    # Heavy dark-steel architectural corner columns + concrete anchor footings
    for sx in (-tw * 0.46, tw * 0.46):
        for sy in (-tw * 0.46, tw * 0.46):
            add_cyl(f"sl_foot_{sx:.2f}_{sy:.2f}", (tx + sx, ty + sy, 0.03), 0.048, 0.042, 0.06, 10, mats["tt_limestone"])
            add_cyl(f"sl_post_{sx:.2f}_{sy:.2f}", (tx + sx, ty + sy, (deck_z + 0.36) * 0.5), 0.026, 0.028, deck_z + 0.36, 10, mats["tt_steel"])
    # Cedar slatted under-deck architectural privacy screen on west/east lower sides
    for si in range(6):
        sy = ty - 0.16 + si * 0.064
        add_box(f"sl_slat_w_{si}", (tx - tw * 0.46, sy, deck_z * 0.46), (0.02, 0.035, deck_z * 0.86), mats["tt_cedar"])
        add_box(f"sl_slat_e_{si}", (tx + tw * 0.46, sy, deck_z * 0.46), (0.02, 0.035, deck_z * 0.86), mats["tt_cedar"])
    # Heavy steel perimeter platform frame + cedar plank launch deck
    add_box("sl_frame", (tx, ty, deck_z - 0.02), (tw + 0.08, tw + 0.08, 0.04), mats["tt_steel"], bevel=0.005)
    add_box("sl_deck", (tx, ty, deck_z + 0.01), (tw + 0.04, tw + 0.04, 0.03), mats["tt_cedar"], bevel=0.004)
    # Full wrap-around safety railings + crisp vertical balusters (leaving front -Y slide portal & back +Y stair entry open)
    for side_x in (-tw * 0.46, tw * 0.46):
        add_box(f"sl_rail_top_{side_x:.2f}", (tx + side_x, ty, deck_z + 0.17), (0.024, tw + 0.02, 0.024), mats["tt_gold"])
        add_box(f"sl_rail_mid_{side_x:.2f}", (tx + side_x, ty, deck_z + 0.09), (0.018, tw, 0.018), mats["tt_steel"])
        for bi in range(6):
            by = ty - tw * 0.40 + bi * (tw * 0.80 / 5)
            add_box(f"sl_bal_{side_x:.2f}_{bi}", (tx + side_x, by, deck_z + 0.09), (0.012, 0.012, 0.15), mats["tt_steel"])
    # Flared dark-green & gold launch arch hood on front (-Y) of deck!
    add_box("sl_hood_l", (tx - 0.15, ty - tw * 0.46, deck_z + 0.13), (0.09, 0.035, 0.24), mats["tt_green"], bevel=0.005)
    add_box("sl_hood_r", (tx + 0.15, ty - tw * 0.46, deck_z + 0.13), (0.09, 0.035, 0.24), mats["tt_green"], bevel=0.005)
    add_box("sl_hood_top", (tx, ty - tw * 0.46, deck_z + 0.24), (0.39, 0.045, 0.045), mats["tt_gold"], bevel=0.006)
    # Sleek modern cantilevered architectural shed roof (angled cedar soffit + standing-seam slate roof!)
    add_box("sl_roof_soffit", (tx, ty - 0.03, deck_z + 0.38), (tw + 0.26, tw + 0.30, 0.028), mats["tt_cedar"], rot=(-0.14, 0.0, 0.0))
    add_box("sl_roof_top", (tx, ty - 0.03, deck_z + 0.41), (tw + 0.30, tw + 0.34, 0.036), mats["tt_slate"], rot=(-0.14, 0.0, 0.0), bevel=0.006)
    add_box("sl_roof_fascia", (tx, ty - 0.03, deck_z + 0.395), (tw + 0.31, tw + 0.35, 0.018), mats["tt_gold"], rot=(-0.14, 0.0, 0.0))

    # SOLID ARCHITECTURAL STAIRCASE ON BACK (+Y) — ZERO FLOATING STEPS!
    # Twin continuous diagonal steel stringer beams running cleanly from concrete pad to launch deck!
    stair_y0 = ty + tw * 0.46
    stair_y1 = ty + tw * 0.46 + 0.56
    stair_len = math.hypot(stair_y1 - stair_y0, deck_z)
    stair_ang = math.atan2(deck_z, stair_y1 - stair_y0)
    mid_sy = (stair_y0 + stair_y1) * 0.5
    mid_sz = deck_z * 0.5
    add_box("sl_stair_pad", (tx, stair_y1 + 0.05, 0.018), (0.36, 0.18, 0.036), mats["tt_limestone"])
    for hx in (-0.135, 0.135):
        # Solid steel stringer beam supporting every tread (sloping UP from +Y ground to -Y deck!)
        add_box(f"sl_stringer_{hx:.2f}", (tx + hx, mid_sy, mid_sz + 0.015), (0.028, stair_len, 0.068), mats["tt_steel"], rot=(-stair_ang, 0.0, 0.0))
        # Continuous tubular gold handrail parallel to stringer
        add_box(f"sl_hand_{hx:.2f}", (tx + hx, mid_sy, mid_sz + 0.175), (0.022, stair_len + 0.04, 0.022), mats["tt_gold"], rot=(-stair_ang, 0.0, 0.0))
        # Vertical stanchion posts connecting stringer to handrail!
        for pi in range(5):
            pf = pi / 4.0
            py = stair_y1 - pf * (stair_y1 - stair_y0)
            pz = pf * deck_z
            add_box(f"sl_stpost_{hx:.2f}_{pi}", (tx + hx, py, pz + 0.095), (0.016, 0.016, 0.16), mats["tt_steel"])
    for st in range(10):
        frac = (st + 0.5) / 10.0
        sy = stair_y1 - frac * (stair_y1 - stair_y0)
        sz = frac * deck_z
        # Steel riser + cedar/rubber non-slip tread nested tightly inside the stringers!
        add_box(f"sl_tread_{st}", (tx, sy, sz), (0.25, 0.072, 0.022), mats["tt_rubber_dark"])
        add_box(f"sl_riser_{st}", (tx, sy - 0.03, sz - 0.032), (0.25, 0.014, 0.064), mats["tt_steel"])

    # Smooth Gleaming Stainless-Steel & Gold S-Curve Speed Slide Chute lofted in bmesh descending toward -Y!
    chute_mesh = bpy.data.meshes.new("speed_slide_chute")
    chute_obj = bpy.data.objects.new("speed_slide_chute", chute_mesh)
    bpy.context.collection.objects.link(chute_obj)
    bm = bmesh.new()
    rail_mesh = bpy.data.meshes.new("speed_slide_rails")
    rail_obj = bpy.data.objects.new("speed_slide_rails", rail_mesh)
    bpy.context.collection.objects.link(rail_obj)
    bm_r = bmesh.new()

    c_segs = 22
    c_rings = []
    rl_rings = []
    rr_rings = []
    for i in range(c_segs + 1):
        t = i / c_segs
        cy = (ty - tw * 0.46) - t * 1.18
        cx = tx + math.sin(t * math.pi * 1.45) * 0.21
        cz = deck_z * math.pow(1.0 - t, 1.38) + 0.035
        # Smooth gleaming stainless inner trough
        p0 = bm.verts.new((cx - 0.115, cy, cz + 0.105))
        p1 = bm.verts.new((cx - 0.082, cy, cz))
        p2 = bm.verts.new((cx + 0.082, cy, cz))
        p3 = bm.verts.new((cx + 0.115, cy, cz + 0.105))
        p4 = bm.verts.new((cx + 0.132, cy, cz + 0.105))
        p5 = bm.verts.new((cx + 0.098, cy, cz - 0.032))
        p6 = bm.verts.new((cx - 0.098, cy, cz - 0.032))
        p7 = bm.verts.new((cx - 0.132, cy, cz + 0.105))
        c_rings.append((p0, p1, p2, p3, p4, p5, p6, p7))
        # Gold top safety lip moldings along both edges of the chute
        rl_rings.append((
            bm_r.verts.new((cx - 0.138, cy, cz + 0.105)),
            bm_r.verts.new((cx - 0.110, cy, cz + 0.105)),
            bm_r.verts.new((cx - 0.110, cy, cz + 0.132)),
            bm_r.verts.new((cx - 0.138, cy, cz + 0.132)),
        ))
        rr_rings.append((
            bm_r.verts.new((cx + 0.110, cy, cz + 0.105)),
            bm_r.verts.new((cx + 0.138, cy, cz + 0.105)),
            bm_r.verts.new((cx + 0.138, cy, cz + 0.132)),
            bm_r.verts.new((cx + 0.110, cy, cz + 0.132)),
        ))
    for i in range(c_segs):
        rA, rB = c_rings[i], c_rings[i + 1]
        for k in range(8):
            kn = (k + 1) % 8
            bm.faces.new((rA[k], rA[kn], rB[kn], rB[k]))
        for rings in (rl_rings, rr_rings):
            a, b = rings[i], rings[i + 1]
            for k in range(4):
                kn = (k + 1) % 4
                bm_r.faces.new((a[k], a[kn], b[kn], b[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(chute_mesh)
    bm.free()
    chute_obj.data.materials.append(mats["tt_chrome"])
    for p in chute_obj.data.polygons:
        p.use_smooth = True

    bmesh.ops.recalc_face_normals(bm_r, faces=bm_r.faces)
    bm_r.to_mesh(rail_mesh)
    bm_r.free()
    rail_obj.data.materials.append(mats["tt_gold"])
    for p in rail_obj.data.polygons:
        p.use_smooth = True

    for frac in (0.30, 0.62, 0.88):
        sy = (ty - tw * 0.46) - frac * 1.18
        sx = tx + math.sin(frac * math.pi * 1.45) * 0.21
        sz = deck_z * math.pow(1.0 - frac, 1.38)
        if sz > 0.05:
            add_cyl(f"chute_leg_{frac:.2f}", (sx, sy, sz * 0.5), 0.022, 0.026, sz, 10, mats["tt_steel"])
            add_cyl(f"chute_foot_{frac:.2f}", (sx, sy, 0.015), 0.04, 0.036, 0.03, 10, mats["tt_limestone"])

    # 2. REAL SCULPTED SWISS-CHEESE CLIMBING WEDGES WITH TRUE BOOLEAN SEE-THROUGH HOLES! (Left wing, photo-1.jpg!)
    cheese_specs = [
        (-0.96, -0.04, 0.34, 0.62, 0.46),
        (-0.68, -0.42, -0.40, 0.54, 0.38),
        (-0.82, 0.36, 0.16, 0.56, 0.42),
    ]
    for idx, (cx, cy, ang, cw, ch) in enumerate(cheese_specs):
        # Create organic curved-top cheese wedge silhouette in bmesh!
        cmesh = bpy.data.meshes.new(f"cheese_wedge_{idx}")
        cobj = bpy.data.objects.new(f"cheese_wedge_{idx}", cmesh)
        bpy.context.collection.objects.link(cobj)
        bm_c = bmesh.new()
        thick = 0.09
        n_arc = 10
        front_verts = []
        back_verts = []
        # Bottom corners + gently arched irregular Swiss-cheese top profile
        pts_2d = [(-cw * 0.5, 0.0), (cw * 0.5, 0.0)]
        for k in range(n_arc + 1):
            u = 1.0 - (k / n_arc)
            px = -cw * 0.5 + u * cw
            pz = ch * (0.68 + 0.32 * math.sin(u * math.pi)) + math.sin(u * math.pi * 2.5 + idx) * 0.035
            pts_2d.append((px, pz))
        for px, pz in pts_2d:
            front_verts.append(bm_c.verts.new((px, -thick * 0.5, pz)))
            back_verts.append(bm_c.verts.new((px, thick * 0.5, pz)))
        bm_c.faces.new(front_verts)
        bm_c.faces.new(list(reversed(back_verts)))
        n_p = len(pts_2d)
        for k in range(n_p):
            kn = (k + 1) % n_p
            bm_c.faces.new((front_verts[k], back_verts[k], back_verts[kn], front_verts[kn]))
        bmesh.ops.recalc_face_normals(bm_c, faces=bm_c.faces)
        bmesh.ops.bevel(bm_c, geom=list(bm_c.edges), offset=0.012, segments=2, affect="EDGES", clamp_overlap=True)
        bm_c.to_mesh(cmesh)
        bm_c.free()
        cobj.data.materials.append(mats["tt_cheese"])

        # Punch 4 REAL circular see-through holes using Blender Boolean Difference modifier!
        hole_specs = [
            (-cw * 0.24, ch * 0.56, 0.058),
            (cw * 0.04, ch * 0.36, 0.068),
            (cw * 0.26, ch * 0.60, 0.048),
            (-cw * 0.08, ch * 0.18, 0.040),
        ]
        for hi, (hx, hz, hr) in enumerate(hole_specs):
            cutter = add_cyl(f"cut_{idx}_{hi}", (hx, 0.0, hz), hr, hr, thick + 0.14, 14, mats["tt_cheese_hole"], rot=(math.pi * 0.5, 0.0, 0.0))
            mod = cobj.modifiers.new(name=f"Hole_{hi}", type="BOOLEAN")
            mod.operation = "DIFFERENCE"
            mod.object = cutter
            mod.solver = "EXACT"
            bpy.context.view_layer.objects.active = cobj
            bpy.ops.object.modifier_apply(modifier=mod.name)
            bpy.data.objects.remove(cutter, do_unlink=True)

        cobj.location = Vector((cx, cy, 0.0))
        cobj.rotation_euler = (0.0, 0.0, ang)

    # Golden Crawl-Through Play Tunnel connecting the Cheese Climbers (photo-1.jpg left!)
    tunnel = add_cyl("cheese_tunnel", (-0.82, -0.22, 0.115), 0.105, 0.105, 0.34, 14, mats["tt_gold"], rot=(0.0, math.pi * 0.5, 0.55))
    for p in tunnel.data.polygons:
        p.use_smooth = True
    # 3 Smooth Dome Red Rubber Safety Mounds on the playground pad (photo-1.jpg!)
    for mi, (mx, my, mr, mh) in enumerate([(-1.08, 0.24, 0.14, 0.09), (-0.54, 0.16, 0.12, 0.075), (-1.04, -0.44, 0.13, 0.085)]):
        m_mesh = bpy.data.meshes.new(f"mound_{mi}")
        m_obj = bpy.data.objects.new(f"mound_{mi}", m_mesh)
        bpy.context.collection.objects.link(m_obj)
        bm_m = bmesh.new()
        bmesh.ops.create_uvsphere(bm_m, u_segments=14, v_segments=8, radius=1.0)
        for v in bm_m.verts:
            if v.co.z < 0.0:
                v.co.z = 0.0
            v.co.x *= mr
            v.co.y *= mr * 1.18
            v.co.z *= mh
        bm_m.to_mesh(m_mesh)
        bm_m.free()
        m_obj.location = Vector((mx, my, 0.0))
        m_obj.data.materials.append(mats["tt_terracotta"])
        for p in m_obj.data.polygons:
            p.use_smooth = True

    # 3. CONCRETE AMPHITHEATER SEATING STEPS & RAISED LIMESTONE PLANTER WALL (photo-1.jpg center!)
    for step_i in range(3):
        add_box(
            f"amp_step_{step_i}",
            (-0.34 + step_i * 0.045, -0.22, 0.025 + step_i * 0.042),
            (0.055, 0.72, 0.045),
            mats["tt_limestone"],
            bevel=0.004,
        )
    # Raised limestone planter bed with sculpted ornamental shrubs
    add_box("planter_wall", (-0.34, 0.24, 0.09), (0.20, 0.28, 0.18), mats["tt_limestone"], bevel=0.008)
    for bi, (bx, by, br) in enumerate([(-0.36, 0.18, 0.085), (-0.32, 0.28, 0.095), (-0.35, 0.24, 0.075)]):
        sh_mesh = bpy.data.meshes.new(f"shrub_{bi}")
        sh_obj = bpy.data.objects.new(f"shrub_{bi}", sh_mesh)
        bpy.context.collection.objects.link(sh_obj)
        bm_s = bmesh.new()
        bmesh.ops.create_icosphere(bm_s, subdivisions=2, radius=br)
        for v in bm_s.verts:
            v.co.z *= 0.72
        bm_s.to_mesh(sh_mesh)
        bm_s.free()
        sh_obj.location = Vector((bx, by, 0.20))
        sh_obj.data.materials.append(mats["tt_foliage"])
        for p in sh_obj.data.polygons:
            p.use_smooth = True

    # 4. PLAY 60 ATHLETIC OBSTACLE ZONE (Right wing — directly from photo-1.jpg!)
    # A. 3 Dark-Charcoal Padded Tackle-Dummy Pillars on steel baseplates
    for ti, (dx, dy) in enumerate([(0.56, -0.06), (0.68, -0.22), (0.58, -0.34)]):
        add_cyl(f"tack_base_{ti}", (dx, dy, 0.015), 0.062, 0.055, 0.03, 12, mats["tt_steel"])
        pad = add_cyl(f"tack_pad_{ti}", (dx, dy, 0.145), 0.042, 0.044, 0.24, 14, mats["tt_rubber_dark"])
        for p in pad.data.polygons:
            p.use_smooth = True
        add_cyl(f"tack_cap_{ti}", (dx, dy, 0.27), 0.043, 0.032, 0.025, 12, mats["tt_gold"])

    # B. 3 Curved Modern Agility Wave-Ramps with Sweeping Golden Handrails (photo-1.jpg!)
    for wi, (wx, wy, wang) in enumerate([(0.46, -0.58, 0.28), (0.86, -0.64, -0.45), (0.98, 0.22, 0.18)]):
        wp = bpy.data.objects.new(f"wave_{wi}", None)
        bpy.context.collection.objects.link(wp)
        wp.location = Vector((wx, wy, 0.0))
        wp.rotation_euler = (0.0, 0.0, wang)
        for seg in range(6):
            u = (seg + 0.5) / 6.0
            sx_l = -0.20 + u * 0.40
            sz_l = 0.03 + math.sin(u * math.pi) * 0.11
            ang_y = -math.cos(u * math.pi) * 0.42
            deck_s = add_box(f"wv_d_{wi}_{seg}", (sx_l, 0.0, sz_l), (0.075, 0.13, 0.028), mats["tt_rubber_dark"], rot=(0.0, ang_y, 0.0))
            deck_s.parent = wp
            rail_s = add_box(f"wv_r_{wi}_{seg}", (sx_l, -0.068, sz_l + 0.08), (0.078, 0.014, 0.016), mats["tt_gold"], rot=(0.0, ang_y, 0.0))
            rail_s.parent = wp
        for side_x in (-0.16, 0.0, 0.16):
            st_p = add_cyl(f"wv_p_{wi}_{side_x:.2f}", (side_x, -0.068, 0.09), 0.010, 0.010, 0.18, 8, mats["tt_gold"])
            st_p.parent = wp

    # C. Tall Smooth Curved Yellow Tubular Play 60 Overhead Climber & Hanging Green Balance Pods (photo-1.jpg!)
    for side_y in (-0.16, 0.16):
        arc_mesh = bpy.data.meshes.new(f"climber_tube_{side_y:.2f}")
        arc_obj = bpy.data.objects.new(f"climber_tube_{side_y:.2f}", arc_mesh)
        bpy.context.collection.objects.link(arc_obj)
        bm_a = bmesh.new()
        arc_steps = 16
        tube_r = 0.017
        rings = []
        for s in range(arc_steps + 1):
            am = (s / arc_steps) * math.pi
            cx = 0.92 + math.cos(am) * 0.30
            cz = math.sin(am) * 0.35
            # Outward normal along arch in XZ plane
            nx = math.cos(am)
            nz = math.sin(am)
            ring = []
            for k in range(8):
                th = (k / 8.0) * math.pi * 2.0
                vx = cx + math.cos(th) * tube_r * nx
                vy = -0.18 + side_y + math.sin(th) * tube_r
                vz = max(0.0, cz + math.cos(th) * tube_r * nz)
                ring.append(bm_a.verts.new((vx, vy, vz)))
            rings.append(ring)
        for s in range(arc_steps):
            ra, rb = rings[s], rings[s + 1]
            for k in range(8):
                kn = (k + 1) % 8
                bm_a.faces.new((ra[k], ra[kn], rb[kn], rb[k]))
        bmesh.ops.recalc_face_normals(bm_a, faces=bm_a.faces)
        bm_a.to_mesh(arc_mesh)
        bm_a.free()
        arc_obj.data.materials.append(mats["tt_gold"])
        for p in arc_obj.data.polygons:
            p.use_smooth = True
    for ri in range(7):
        am = ((ri + 1) / 8.0) * math.pi
        rx = 0.92 + math.cos(am) * 0.30
        rz = math.sin(am) * 0.35
        add_cyl(f"climber_rung_{ri}", (rx, -0.18, rz), 0.012, 0.012, 0.33, 8, mats["tt_steel"], rot=(math.pi * 0.5, 0.0, 0.0))
        if ri in (2, 3, 4):
            # Suspended green climbing rings / balance pods!
            add_cyl(f"pod_rope_{ri}", (rx, -0.18, rz - 0.09), 0.006, 0.006, 0.16, 6, mats["tt_steel"])
            add_cyl(f"pod_disc_{ri}", (rx, -0.18, rz - 0.18), 0.048, 0.044, 0.022, 10, mats["tt_green"])

    # 5. MODERN ARCHITECTURAL CEDAR BENCHES & MULTI-HEAD BLACK PLAZA LAMP POSTS (photo-1.jpg!)
    for bx, by, rot in [(-0.48, -0.82, 0.0), (0.48, -0.82, 0.0), (1.06, -0.45, math.pi * 0.5)]:
        bp = bpy.data.objects.new(f"bench_{bx:.2f}", None)
        bpy.context.collection.objects.link(bp)
        bp.location = Vector((bx, by, 0.0))
        bp.rotation_euler = (0.0, 0.0, rot)
        for nm, l, s, m, rt in [
            ("seat", (0.0, 0.0, 0.072), (0.32, 0.095, 0.024), mats["tt_cedar"], (0.0, 0.0, 0.0)),
            ("back", (0.0, 0.045, 0.132), (0.32, 0.022, 0.088), mats["tt_cedar"], (-0.18, 0.0, 0.0)),
            ("l1", (-0.12, 0.0, 0.036), (0.022, 0.088, 0.072), mats["tt_steel"], (0.0, 0.0, 0.0)),
            ("l2", (0.12, 0.0, 0.036), (0.022, 0.088, 0.072), mats["tt_steel"], (0.0, 0.0, 0.0)),
        ]:
            o = add_box(f"pg_b_{bx:.2f}_{nm}", l, s, m, rot=rt)
            o.parent = bp

    for li, (lx, ly) in enumerate([(-0.42, -0.62), (0.38, -0.35), (0.82, 0.42)]):
        add_cyl(f"lamp_base_{li}", (lx, ly, 0.04), 0.038, 0.028, 0.08, 10, mats["tt_steel"])
        add_cyl(f"lamp_pole_{li}", (lx, ly, 0.36), 0.015, 0.012, 0.64, 8, mats["tt_steel"])
        add_box(f"lamp_arm_{li}", (lx, ly, 0.66), (0.16, 0.02, 0.02), mats["tt_steel"])
        for side_x in (-0.07, 0.07):
            add_box(f"lamp_head_{li}_{side_x:.2f}", (lx + side_x, ly, 0.675), (0.05, 0.045, 0.022), mats["tt_steel"])
            add_box(f"lamp_glow_{li}_{side_x:.2f}", (lx + side_x, ly, 0.658), (0.042, 0.036, 0.012), mats["tt_warm_glow"])

    export_glb("titletown_playground.glb")


# ==============================================================================
# 4. LODGE KOHLER BOUTIQUE HOTEL
# ==============================================================================
def build_lodge_kohler():
    """4-story limestone & dark-bronze Titletown boutique hotel with porte-cochere & glass balconies."""
    clear_scene()
    mats = make_titletown_palette()

    w, d, h = 1.68, 1.18, 1.48
    # Base podium + main 4-story limestone massing
    add_box("lk_base", (0.0, 0.0, 0.16), (w + 0.06, d + 0.06, 0.32), mats["tt_limestone"], bevel=0.01)
    add_box("lk_body", (0.0, 0.0, 0.32 + (h - 0.32) * 0.5), (w, d, h - 0.32), mats["tt_limestone"], bevel=0.012)
    # Architectural horizontal bronze floor stringcourses + stepped rooftop cornice
    for fz in (0.33, 0.62, 0.91, 1.20, 1.48):
        add_box(f"lk_band_{fz:.2f}", (0.0, 0.0, fz), (w + 0.08, d + 0.08, 0.035), mats["tt_wood"])
    add_box("lk_penthouse", (0.0, 0.05, h + 0.11), (w * 0.72, d * 0.66, 0.22), mats["tt_slate"])
    add_box("lk_roof_trim", (0.0, 0.05, h + 0.23), (w * 0.76, d * 0.70, 0.032), mats["tt_gold"])

    # Warm glowing curtain wall window bays on all 4 facades (faces +X toward Lambeau & -Y toward Titletown Plaza!)
    for fz in (0.47, 0.76, 1.05, 1.34):
        add_curtain_wall(f"lk_wf_{fz:.2f}", (0.0, -d * 0.5, fz), w * 0.82, 0.19, 6, 1, "-Y", mats["tt_steel"], mats["tt_window_warm"])
        add_curtain_wall(f"lk_wb_{fz:.2f}", (0.0, d * 0.5, fz), w * 0.82, 0.19, 6, 1, "+Y", mats["tt_steel"], mats["tt_window_warm"])
        add_curtain_wall(f"lk_we_{fz:.2f}", (w * 0.5, 0.0, fz), d * 0.76, 0.19, 4, 1, "+X", mats["tt_steel"], mats["tt_window_warm"])
        add_curtain_wall(f"lk_ww_{fz:.2f}", (-w * 0.5, 0.0, fz), d * 0.76, 0.19, 4, 1, "-X", mats["tt_steel"], mats["tt_window_warm"])

    # Recessed Bronze Balconies on East & South facades
    for fz in (0.64, 0.93, 1.22):
        for bx in (-0.42, 0.42):
            add_box(f"lk_bal_f_{fz:.2f}_{bx:.2f}", (bx, -d * 0.5 - 0.055, fz), (0.34, 0.10, 0.022), mats["tt_steel"])
            add_box(f"lk_bal_r_{fz:.2f}_{bx:.2f}", (bx, -d * 0.5 - 0.10, fz + 0.055), (0.34, 0.015, 0.09), mats["tt_steel"])

    # Grand Porte-Cochere Entry Canopy facing Lambeau (+X) with limestone piers & glowing soffit
    add_box("lk_canopy", (w * 0.5 + 0.18, 0.0, 0.30), (0.38, 0.62, 0.055), mats["tt_wood"])
    add_box("lk_canopy_glow", (w * 0.5 + 0.18, 0.0, 0.268), (0.28, 0.48, 0.016), mats["tt_warm_glow"])
    for py in (-0.25, 0.25):
        add_box(f"lk_pier_{py:.2f}", (w * 0.5 + 0.32, py, 0.15), (0.09, 0.09, 0.30), mats["tt_limestone"])
    add_curtain_wall("lk_lobby_e", (w * 0.5, 0.0, 0.16), 0.56, 0.26, 4, 1, "+X", mats["tt_steel"], mats["tt_window_warm"])

    export_glb("titletown_lodge_kohler.glb")


# ==============================================================================
# 5. HINTERLAND CRAFT BREWERY & TAPROOM
# ==============================================================================
def build_hinterland_brewery():
    """Industrial brick-and-timber Green Bay craft brewery with sawtooth roof, copper kettles & patio."""
    clear_scene()
    mats = make_titletown_palette()

    w, d, h = 1.54, 1.14, 0.72
    add_box("hb_found", (0.0, 0.0, 0.045), (w + 0.05, d + 0.05, 0.09), mats["tt_limestone"])
    add_box("hb_body", (0.0, 0.0, 0.09 + h * 0.5), (w, d, h), mats["tt_brick"], bevel=0.01)
    # Dark charred-cedar upper brewery clerestory band
    add_box("hb_upper", (0.0, 0.0, 0.09 + h + 0.11), (w + 0.02, d + 0.02, 0.22), mats["tt_wood"])

    # Classic Sawtooth Industrial Brewery Roof (3 sloped north-light roof bays!)
    bay_w = w / 3.0
    for bi in range(3):
        bx = -w * 0.5 + bay_w * (bi + 0.5)
        add_box(f"hb_saw_{bi}", (bx, 0.0, 0.09 + h + 0.27), (bay_w + 0.02, d + 0.08, 0.04), mats["tt_slate"], rot=(0.0, 0.28, 0.0))
        add_box(f"hb_clere_{bi}", (bx - bay_w * 0.45, 0.0, 0.09 + h + 0.27), (0.024, d - 0.10, 0.13), mats["tt_window_warm"])

    # Tall arched/mullioned factory brewpub windows + visible gleaming copper brewing kettles!
    add_curtain_wall("hb_we", (w * 0.5, 0.0, 0.42), d * 0.76, 0.46, 5, 2, "+X", mats["tt_steel"], mats["tt_window_warm"])
    add_curtain_wall("hb_wf", (0.0, -d * 0.5, 0.42), w * 0.78, 0.46, 6, 2, "-Y", mats["tt_steel"], mats["tt_window_warm"])
    add_curtain_wall("hb_ww", (-w * 0.5, 0.0, 0.42), d * 0.76, 0.46, 5, 2, "-X", mats["tt_steel"], mats["tt_window_warm"])

    # Gleaming Copper Brew Kettles silhouetted right outside the brewing alcove / glass showcase!
    for ki, ky in enumerate((-0.24, 0.0, 0.24)):
        add_cyl(f"kettle_{ki}", (-w * 0.5 - 0.11, ky, 0.34), 0.10, 0.095, 0.48, 12, mats["tt_copper"])
        add_cyl(f"kettle_dome_{ki}", (-w * 0.5 - 0.11, ky, 0.61), 0.095, 0.03, 0.08, 12, mats["tt_copper"])
    # Brick brewpub chimney stack
    add_box("hb_chim", (w * 0.34, d * 0.36, 0.78), (0.18, 0.18, 0.88), mats["tt_brick"])
    add_box("hb_chim_cap", (w * 0.34, d * 0.36, 1.23), (0.22, 0.22, 0.03), mats["tt_steel"])

    # Cozy Outdoor Beer-Garden Cedar Pergola on South-West corner
    add_box("hb_patio_canopy", (0.0, -d * 0.5 - 0.22, 0.42), (w * 0.86, 0.42, 0.038), mats["tt_wood"])
    for px in (-0.56, -0.18, 0.18, 0.56):
        add_box(f"hb_post_{px:.2f}", (px, -d * 0.5 - 0.38, 0.21), (0.048, 0.048, 0.42), mats["tt_wood"])
        add_cyl(f"hb_bulb_{px:.2f}", (px, -d * 0.5 - 0.22, 0.385), 0.02, 0.02, 0.025, 6, mats["tt_warm_glow"])

    export_glb("titletown_hinterland.glb")


# ==============================================================================
# 6. TITLETOWNHOMES CONTEMPORARY 3-STORY TOWNHOME ROW (photo-1.jpg!)
# ==============================================================================
def build_titletown_townhomes():
    """5 connected contemporary 3-story black-and-white gabled TitletownHomes with glass balconies."""
    clear_scene()
    mats = make_titletown_palette()

    units = 5
    uw = 0.54
    ud = 0.66
    uh = 0.94
    total_w = units * uw

    for i in range(units):
        ux = -total_w * 0.5 + uw * (i + 0.5)
        is_white = i % 2 == 0
        wall_mat = mats["tt_white"] if is_white else mats["tt_slate"]
        # Stepped facade depth for authentic modern townhome rhythm
        uy = -0.025 if is_white else 0.025

        add_box(f"th_found_{i}", (ux, uy, 0.035), (uw - 0.01, ud, 0.07), mats["tt_limestone"])
        add_box(f"th_body_{i}", (ux, uy, 0.07 + uh * 0.5), (uw - 0.02, ud - 0.02, uh), wall_mat, bevel=0.008)
        # Pitched modern dark standing-seam gable roof
        add_gable_roof(f"th_roof_{i}", (ux, uy, 0.07 + uh), uw + 0.02, ud + 0.06, 0.22, True, mats["tt_slate"])
        # Warm cedar vertical entry accent + front door
        add_box(f"th_entry_{i}", (ux - 0.11, uy - ud * 0.5 - 0.005, 0.20), (0.14, 0.025, 0.26), mats["tt_cedar"])
        # Recessed 2nd & 3rd floor glass balconies & tall contemporary windows facing the football field (-Y!)
        for fz in (0.48, 0.78):
            add_curtain_wall(f"th_wf_{i}_{fz:.2f}", (ux, uy - ud * 0.5 + 0.01, fz), uw * 0.72, 0.20, 3, 1, "-Y", mats["tt_steel"], mats["tt_window_warm"])
            add_box(f"th_bal_{i}_{fz:.2f}", (ux, uy - ud * 0.5 - 0.055, fz - 0.10), (uw * 0.76, 0.11, 0.02), mats["tt_steel"])
            add_box(f"th_rail_{i}_{fz:.2f}", (ux, uy - ud * 0.5 - 0.105, fz - 0.04), (uw * 0.76, 0.014, 0.095), mats["tt_steel"])
        # Warm porch light beside entry
        add_box(f"th_lamp_{i}", (ux - 0.19, uy - ud * 0.5 - 0.02, 0.27), (0.024, 0.024, 0.04), mats["tt_warm_glow"])
        # Rear windows (+Y)
        add_curtain_wall(f"th_wb_{i}", (ux, uy + ud * 0.5 - 0.01, 0.60), uw * 0.66, 0.36, 3, 2, "+Y", mats["tt_steel"], mats["tt_window_warm"])

    export_glb("titletown_townhomes.glb")


if __name__ == "__main__":
    build_ariens_hill()
    build_hyvee_plaza_pavilion()
    build_playground()
    build_lodge_kohler()
    build_hinterland_brewery()
    build_titletown_townhomes()
    print("All 6 Blender 4.0 Titletown District architectural landmarks generated successfully!")
