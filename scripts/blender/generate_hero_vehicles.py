"""
Generate 4 sculpted, smooth-shaded, mid-poly hero vehicles in Blender 4.0
and export them as glTF 2.0 (.glb) in Oshkosh GTR's exact native coordinate frame:
  +X = forward, +Y = up (glTF), Z = width; origin at bodyGroup (y = 3.0 above ground).

Named materials are matched automatically by `VehicleBuilders.ts`:
  - `body_paint`      -> linked to vehicle's live clearcoat `chassisMat` (custom paint + wreck char)
  - `body_secondary`  -> secondary accent (e.g. white PD doors/roof)
  - `glass_cabin`     -> translucent smoked clearcoat glass (reveals seated 3D driver!)
  - `trim_dark`       -> matte carbon / black bumpers, wheel wells, diffuser, window seals
  - `trim_chrome`     -> polished chrome grille, exhaust tips, mirror stalks, roof rails
  - `headlight_lens`  -> linked to live reactive `headlightMat`
  - `taillight_lens`  -> linked to live reactive `brakeLightMat`
  - `reverse_lens`    -> linked to live reactive `reverseLightMat`
  - `amber_lens`      -> front amber turn signals
  - `siren_red` / `siren_blue` -> linked to flashing police lightbar materials (cruiser_pd)

Run:
  blender --background --python scripts/blender/generate_hero_vehicles.py
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector

OUT_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "public", "models", "vehicles")
)
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, base_color, roughness=0.45, metallic=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND"
    return mat


def make_vehicle_mats():
    return {
        "body_paint": make_mat("body_paint", (0.85, 0.14, 0.24), roughness=0.18, metallic=0.62),
        "body_secondary": make_mat("body_secondary", (0.94, 0.96, 0.98), roughness=0.20, metallic=0.35),
        "glass_cabin": make_mat("glass_cabin", (0.06, 0.14, 0.24), roughness=0.06, metallic=0.25, alpha=0.36),
        "trim_dark": make_mat("trim_dark", (0.09, 0.10, 0.13), roughness=0.62, metallic=0.22),
        "trim_chrome": make_mat("trim_chrome", (0.86, 0.89, 0.93), roughness=0.14, metallic=0.95),
        "headlight_lens": make_mat("headlight_lens", (1.0, 0.99, 0.92), roughness=0.12, metallic=0.1),
        "taillight_lens": make_mat("taillight_lens", (0.92, 0.10, 0.24), roughness=0.15, metallic=0.1),
        "reverse_lens": make_mat("reverse_lens", (0.88, 0.92, 0.96), roughness=0.15, metallic=0.1),
        "amber_lens": make_mat("amber_lens", (0.98, 0.62, 0.08), roughness=0.18, metallic=0.1),
        "siren_red": make_mat("siren_red", (1.0, 0.12, 0.32), roughness=0.15, metallic=0.1),
        "siren_blue": make_mat("siren_blue", (0.05, 0.72, 1.0), roughness=0.15, metallic=0.1),
    }


def add_lofted_shell(name, stations, mat, smooth=True, subdiv=1):
    """
    Lofts a smooth 3D automotive body shell along longitudinal X stations.
    Each station: (x, half_w_bot, half_w_mid, half_w_top, z_bot, z_mid, z_top, crown)
    Creates an 8-point rounded cross-section per station with subtle crown curvature and
    sculpted wheel-arch tuck!
    """
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()

    rings = []
    for x, wb, wm, wt, zb, zm, zt, crown in stations:
        # 10-vertex symmetric rounded profile around the car cross-section (counter-clockwise looking from +X)
        pts = [
            (x, 0.0, zb),
            (x, wb * 0.72, zb),
            (x, wb, zb + (zm - zb) * 0.24),
            (x, wm, zm),
            (x, wt, zt - crown * 0.25),
            (x, wt * 0.55, zt + crown * 0.65),
            (x, 0.0, zt + crown),
            (x, -wt * 0.55, zt + crown * 0.65),
            (x, -wt, zt - crown * 0.25),
            (x, -wm, zm),
            (x, -wb, zb + (zm - zb) * 0.24),
            (x, -wb * 0.72, zb),
        ]
        rings.append([bm.verts.new(p) for p in pts])

    n = len(rings[0])
    for i in range(len(rings) - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for j in range(n):
            jn = (j + 1) % n
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))

    # Cap rear (rings[0]) and front (rings[-1]) with clean fan to center
    for end_ring, flip in ((rings[0], True), (rings[-1], False)):
        cx = end_ring[0].co.x
        cz = sum(v.co.z for v in end_ring) / n
        center_v = bm.verts.new((cx + (-0.35 if flip else 0.35), 0.0, cz))
        for j in range(n):
            jn = (j + 1) % n
            if flip:
                bm.faces.new((center_v, end_ring[jn], end_ring[j]))
            else:
                bm.faces.new((center_v, end_ring[j], end_ring[jn]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj.data.materials.append(mat)
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True

    if subdiv > 0:
        mod = obj.modifiers.new(name="Subsurf", type="SUBSURF")
        mod.levels = subdiv
        mod.render_levels = subdiv
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.modifier_apply(modifier=mod.name)
        obj.select_set(False)
        for p in obj.data.polygons:
            p.use_smooth = True

    return obj


def add_box(name, loc, size, mat, rot=(0.0, 0.0, 0.0), bevel=0.0, smooth=False):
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
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    return obj


def add_cylinder(name, loc, r, depth, segs, mat, rot=(0.0, 0.0, 0.0)):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r, radius2=r, depth=depth
    )
    bm.to_mesh(mesh)
    bm.free()
    obj.location = Vector(loc)
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def add_wheel_arches(prefix, len_car, wid_car, mats, arch_r=5.2, arch_thick=1.15, arch_z=1.75):
    """Adds sculpted dark wheel-well liners and smooth continuous curved fender flares above all 4 wheel wells."""
    wx = len_car * 0.31
    wy = wid_car * 0.485
    for sx in (-1, 1):
        for sy in (-1, 1):
            # Dark wheel-well recess liner behind tire (kept cleanly above tire ground contact)
            add_cylinder(
                f"{prefix}_well_{sx}_{sy}",
                (sx * wx, sy * (wy - 1.5), arch_z + 0.85),
                arch_r * 0.78,
                2.6,
                14,
                mats["trim_dark"],
                rot=(math.pi * 0.5, 0.0, 0.0),
            )
            # Smooth continuous curved fender flare arch built as a connected bmesh half-ring
            mesh = bpy.data.meshes.new(f"{prefix}_arch_{sx}_{sy}")
            obj = bpy.data.objects.new(f"{prefix}_arch_{sx}_{sy}", mesh)
            bpy.context.collection.objects.link(obj)
            bm = bmesh.new()
            segs = 14
            r_in = arch_r - 0.15
            r_out = arch_r + 0.68
            y_in = sy * (wy - arch_thick * 0.45)
            y_out = sy * (wy + arch_thick * 0.52)
            rings = []
            for i in range(segs + 1):
                ang = math.pi * (0.04 + 0.92 * (i / segs))
                ca, sa = math.cos(ang), math.sin(ang)
                x_in = sx * wx + ca * r_in
                z_in = arch_z + sa * r_in
                x_out = sx * wx + ca * r_out
                z_out = arch_z + sa * r_out
                v0 = bm.verts.new((x_in, y_in, z_in))
                v1 = bm.verts.new((x_out, y_in, z_out))
                v2 = bm.verts.new((x_out, y_out, z_out))
                v3 = bm.verts.new((x_in, y_out, z_in))
                rings.append((v0, v1, v2, v3))
            for i in range(segs):
                a, b = rings[i], rings[i + 1]
                for k in range(4):
                    kn = (k + 1) % 4
                    bm.faces.new((a[k], a[kn], b[kn], b[k]))
            bm.faces.new((rings[0][3], rings[0][2], rings[0][1], rings[0][0]))
            bm.faces.new((rings[-1][0], rings[-1][1], rings[-1][2], rings[-1][3]))
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            bm.to_mesh(mesh)
            bm.free()
            obj.data.materials.append(mats["trim_dark"])
            for p in obj.data.polygons:
                p.use_smooth = True


def add_side_mirrors(prefix, x_pos, y_half, z_pos, mats):
    for sy in (-1, 1):
        add_box(
            f"{prefix}_mstalk_{sy}",
            (x_pos, sy * (y_half + 0.85), z_pos - 0.15),
            (1.3, 1.8, 0.65),
            mats["trim_dark"],
            rot=(0.0, 0.0, sy * 0.2),
        )
        add_box(
            f"{prefix}_mcap_{sy}",
            (x_pos - 0.15, sy * (y_half + 1.85), z_pos + 0.12),
            (2.2, 2.3, 1.35),
            mats["body_paint"],
            bevel=0.42,
            smooth=True,
        )


def add_exhausts(prefix, x_rear, z_pos, offsets, mats):
    for i, oy in enumerate(offsets):
        add_cylinder(
            f"{prefix}_exh_{i}",
            (x_rear, oy, z_pos),
            0.78,
            2.4,
            10,
            mats["trim_chrome"],
            rot=(0.0, math.pi * 0.5, 0.0),
        )


def add_pillars(prefix, posts, mats):
    """Connects roof cap to lower beltline with sleek angled A/B/C pillars."""
    for idx, (x0, y0, z0, x1, y1, z1, thick) in enumerate(posts):
        p0 = Vector((x0, y0, z0))
        p1 = Vector((x1, y1, z1))
        dv = p1 - p0
        length = dv.length
        mid = (p0 + p1) * 0.5
        # Build aligned cylinder/strut via bmesh
        mesh = bpy.data.meshes.new(f"{prefix}_pil_{idx}")
        obj = bpy.data.objects.new(f"{prefix}_pil_{idx}", mesh)
        bpy.context.collection.objects.link(obj)
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=Vector((thick, thick * 0.85, length)), verts=bm.verts)
        bm.to_mesh(mesh)
        bm.free()
        obj.location = mid
        obj.rotation_mode = "QUATERNION"
        obj.rotation_quaternion = dv.normalized().to_track_quat("Z", "X")
        obj.data.materials.append(mats["trim_dark"])


def merge_and_export(filename):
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
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        objs[0].name = mat_name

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


def build_hero_coupe():
    """Sculpted aerodynamic grand-tourer supercar (Vipera GT Neon / Solaris Apex GT)."""
    clear_scene()
    mats = make_vehicle_mats()
    L, W = 56.0, 26.0
    hL, hW = L * 0.5, W * 0.5

    # Sculpted curved supercar lower body (tapered aero nose, pinched waist, wide muscular rear haunches!)
    body_stations = [
        (-hL + 0.5, hW * 0.78, hW * 0.90, hW * 0.76, 1.4, 4.4, 6.9, 0.5),
        (-hL + 5.5, hW * 0.92, hW * 1.02, hW * 0.88, 0.4, 4.6, 7.6, 0.65),
        (-hL * 0.42, hW * 0.94, hW * 1.03, hW * 0.88, 0.3, 4.5, 7.6, 0.65),
        (-2.0, hW * 0.86, hW * 0.94, hW * 0.84, 0.3, 4.2, 7.1, 0.55),
        (hL * 0.36, hW * 0.92, hW * 0.99, hW * 0.84, 0.4, 4.2, 6.7, 0.55),
        (hL - 8.5, hW * 0.88, hW * 0.96, hW * 0.78, 0.5, 3.8, 5.9, 0.50),
        (hL - 2.5, hW * 0.76, hW * 0.84, hW * 0.66, 0.6, 2.9, 4.6, 0.35),
        (hL - 0.2, hW * 0.62, hW * 0.68, hW * 0.52, 0.9, 2.2, 3.4, 0.2),
    ]
    add_lofted_shell("coupe_body", body_stations, mats["body_paint"], smooth=True, subdiv=1)

    # Teardrop curved smoked glass cabin greenhouse
    cabin_stations = [
        (-hL * 0.58, hW * 0.60, hW * 0.56, hW * 0.46, 7.0, 8.2, 9.2, 0.35),
        (-hL * 0.24, hW * 0.72, hW * 0.64, hW * 0.54, 6.8, 9.6, 11.4, 0.45),
        (hL * 0.08, hW * 0.72, hW * 0.64, hW * 0.54, 6.6, 9.5, 11.2, 0.45),
        (hL * 0.36, hW * 0.66, hW * 0.58, hW * 0.44, 6.3, 7.5, 8.3, 0.25),
    ]
    add_lofted_shell("coupe_glass", cabin_stations, mats["glass_cabin"], smooth=True, subdiv=1)

    # Painted sculpted roof panel cap
    roof_stations = [
        (-hL * 0.38, hW * 0.48, hW * 0.48, hW * 0.44, 10.6, 11.0, 11.3, 0.32),
        (-hL * 0.08, hW * 0.53, hW * 0.53, hW * 0.48, 11.1, 11.5, 11.8, 0.38),
        (hL * 0.14, hW * 0.51, hW * 0.51, hW * 0.45, 10.8, 11.1, 11.4, 0.32),
    ]
    add_lofted_shell("coupe_roof", roof_stations, mats["body_paint"], smooth=True, subdiv=1)

    # Dark A & C pillars framing windshield and rear fastback
    posts = []
    for sy in (-1, 1):
        posts.append((hL * 0.33, sy * hW * 0.62, 6.6, hL * 0.12, sy * hW * 0.49, 11.1, 0.85))
        posts.append((-hL * 0.50, sy * hW * 0.58, 7.2, -hL * 0.32, sy * hW * 0.47, 10.9, 1.05))
    add_pillars("coupe", posts, mats)

    # Carbon front aero splitter, side skirts, front radiator grille, rear diffuser
    add_box("splitter", (hL - 0.8, 0.0, 0.55), (4.2, W * 0.86, 0.7), mats["trim_dark"], bevel=0.18)
    add_box("front_grille", (hL - 0.1, 0.0, 2.35), (1.4, W * 0.56, 1.85), mats["trim_dark"], bevel=0.2)
    add_box("rear_diffuser", (-hL + 0.6, 0.0, 1.3), (2.4, W * 0.76, 1.8), mats["trim_dark"], bevel=0.2)
    for sy in (-1, 1):
        add_box(f"skirt_{sy}", (0.0, sy * (hW * 0.89), 0.75), (L * 0.44, 1.4, 0.9), mats["trim_dark"], bevel=0.15)
        add_box(f"intake_{sy}", (-hL * 0.20, sy * (hW * 0.92), 4.2), (5.5, 1.1, 2.3), mats["trim_dark"], bevel=0.2)
        add_box(f"hood_vent_{sy}", (hL * 0.46, sy * 4.2, 6.55), (4.6, 2.4, 0.45), mats["trim_dark"], rot=(0.0, 0.14, 0.0))

    # Sculpted rear GT wing spoiler
    add_box("wing_blade", (-hL + 1.8, 0.0, 9.6), (4.2, W * 0.86, 0.65), mats["trim_dark"], rot=(0.0, -0.14, 0.0), bevel=0.18, smooth=True)
    for sy in (-1, 1):
        add_box(f"wing_end_{sy}", (-hL + 1.8, sy * (W * 0.43), 9.6), (4.6, 0.45, 2.1), mats["body_paint"], bevel=0.1)
        add_box(f"wing_strut_{sy}", (-hL + 2.4, sy * 5.2, 8.2), (2.4, 0.55, 2.7), mats["trim_dark"], rot=(0.0, 0.2, 0.0))

    # Recessed sharp LED headlights + amber corners + full-width rear taillight blade + reverse lamps
    for sy in (-1, 1):
        add_box(f"hl_housing_{sy}", (hL - 2.3, sy * (hW * 0.62), 4.25), (3.6, 4.4, 1.55), mats["trim_dark"], rot=(0.0, 0.24, sy * -0.18), bevel=0.22)
        add_box(f"hl_lens_{sy}", (hL - 1.9, sy * (hW * 0.62), 4.35), (3.1, 3.6, 0.95), mats["headlight_lens"], rot=(0.0, 0.24, sy * -0.18), bevel=0.18)
        add_box(f"hl_amber_{sy}", (hL - 3.0, sy * (hW * 0.80), 4.15), (1.3, 1.0, 0.85), mats["amber_lens"], bevel=0.12)
        add_box(f"tl_brake_{sy}", (-hL + 0.35, sy * (hW * 0.52), 5.45), (1.2, W * 0.30, 1.25), mats["taillight_lens"], bevel=0.16)
        add_box(f"tl_rev_{sy}", (-hL + 0.30, sy * (hW * 0.16), 5.45), (1.15, W * 0.10, 0.95), mats["reverse_lens"], bevel=0.12)
    add_box("tl_housing", (-hL + 0.65, 0.0, 5.45), (1.2, W * 0.82, 1.85), mats["trim_dark"], bevel=0.18)

    add_wheel_arches("coupe", L, W, mats, arch_r=5.25)
    add_side_mirrors("coupe", hL * 0.28, hW * 0.78, 7.6, mats)
    add_exhausts("coupe", -hL + 0.1, 1.35, (-4.6, -2.8, 2.8, 4.6), mats)
    merge_and_export("hero_neon_coupe.glb")


def build_hero_muscle():
    """Wide-hipped American fastback muscle coupe (Sunset Stallion)."""
    clear_scene()
    mats = make_vehicle_mats()
    L, W = 58.0, 27.0
    hL, hW = L * 0.5, W * 0.5

    body_stations = [
        (-hL + 0.4, hW * 0.86, hW * 0.95, hW * 0.84, 1.2, 4.6, 7.7, 0.42),
        (-hL + 6.5, hW * 0.94, hW * 1.02, hW * 0.90, 0.6, 5.0, 8.2, 0.52),
        (-hL * 0.35, hW * 0.94, hW * 1.02, hW * 0.90, 0.5, 4.8, 8.0, 0.48),
        (0.0, hW * 0.89, hW * 0.96, hW * 0.86, 0.5, 4.6, 7.7, 0.46),
        (hL * 0.42, hW * 0.93, hW * 1.00, hW * 0.88, 0.6, 4.7, 7.7, 0.50),
        (hL - 4.0, hW * 0.88, hW * 0.95, hW * 0.82, 0.8, 4.4, 7.2, 0.42),
        (hL - 0.3, hW * 0.82, hW * 0.88, hW * 0.74, 1.1, 3.8, 6.2, 0.25),
    ]
    add_lofted_shell("muscle_body", body_stations, mats["body_paint"], smooth=True, subdiv=1)

    # Fastback greenhouse + sculpted roof cap
    cabin_stations = [
        (-hL * 0.66, hW * 0.70, hW * 0.64, hW * 0.54, 7.8, 8.8, 9.6, 0.32),
        (-hL * 0.26, hW * 0.76, hW * 0.68, hW * 0.58, 7.5, 10.6, 12.6, 0.40),
        (hL * 0.10, hW * 0.76, hW * 0.68, hW * 0.58, 7.4, 10.5, 12.4, 0.40),
        (hL * 0.32, hW * 0.72, hW * 0.64, hW * 0.52, 7.3, 8.6, 9.4, 0.24),
    ]
    add_lofted_shell("muscle_glass", cabin_stations, mats["glass_cabin"], smooth=True, subdiv=1)

    roof_stations = [
        (-hL * 0.36, hW * 0.56, hW * 0.56, hW * 0.52, 11.8, 12.2, 12.6, 0.30),
        (-hL * 0.08, hW * 0.59, hW * 0.59, hW * 0.55, 12.2, 12.6, 13.0, 0.35),
        (hL * 0.13, hW * 0.57, hW * 0.57, hW * 0.52, 12.0, 12.3, 12.7, 0.30),
    ]
    add_lofted_shell("muscle_roof", roof_stations, mats["body_paint"], smooth=True, subdiv=1)

    posts = []
    for sy in (-1, 1):
        posts.append((hL * 0.30, sy * hW * 0.68, 7.5, hL * 0.12, sy * hW * 0.55, 12.3, 0.95))
        posts.append((-hL * 0.60, sy * hW * 0.66, 8.0, -hL * 0.34, sy * hW * 0.54, 12.1, 1.35))
    add_pillars("muscle", posts, mats)

    # Raised hood shaker power-bulge + dark intake scoop
    add_box("hood_bulge", (hL * 0.50, 0.0, 8.05), (14.0, 7.4, 1.35), mats["body_paint"], rot=(0.0, 0.05, 0.0), bevel=0.45, smooth=True)
    add_box("hood_scoop", (hL * 0.66, 0.0, 8.35), (3.8, 5.4, 1.15), mats["trim_dark"], bevel=0.22)

    # Aggressive recessed front muscle grille + chin spoiler + chrome bumper accents
    add_box("muscle_grille", (hL - 0.15, 0.0, 4.35), (1.8, W * 0.72, 2.7), mats["trim_dark"], bevel=0.22)
    add_box("muscle_chin", (hL - 0.4, 0.0, 1.15), (3.4, W * 0.86, 1.1), mats["trim_dark"], bevel=0.2)
    add_box("muscle_grille_bar", (hL + 0.55, 0.0, 4.35), (0.6, W * 0.70, 0.42), mats["trim_chrome"])
    add_box("rear_deck_spoiler", (-hL + 1.4, 0.0, 8.65), (3.0, W * 0.84, 1.15), mats["trim_dark"], rot=(0.0, -0.22, 0.0), bevel=0.22)
    add_box("rear_valance", (-hL + 0.3, 0.0, 1.75), (2.2, W * 0.84, 2.2), mats["trim_dark"], bevel=0.22)

    # Classic recessed quad headlights + tri-bar muscle taillights + reverse lamps
    for sy in (-1, 1):
        add_box(f"m_hl_{sy}", (hL + 0.25, sy * (hW * 0.66), 4.65), (1.1, 3.8, 1.65), mats["headlight_lens"], bevel=0.18)
        add_box(f"m_amb_{sy}", (hL + 0.15, sy * (hW * 0.84), 4.55), (1.0, 1.1, 1.35), mats["amber_lens"], bevel=0.14)
        for bar_i in range(3):
            by = sy * (hW * 0.36 + bar_i * 2.15)
            add_box(f"m_tl_{sy}_{bar_i}", (-hL - 0.05, by, 5.65), (1.0, 1.45, 2.05), mats["taillight_lens"], bevel=0.12)
        add_box(f"m_rev_{sy}", (-hL - 0.05, sy * (hW * 0.16), 5.55), (1.0, 1.65, 1.15), mats["reverse_lens"], bevel=0.12)
    add_box("m_tl_panel", (-hL + 0.35, 0.0, 5.65), (1.1, W * 0.86, 2.75), mats["trim_dark"], bevel=0.2)

    add_wheel_arches("muscle", L, W, mats, arch_r=5.3)
    add_side_mirrors("muscle", hL * 0.24, hW * 0.84, 8.4, mats)
    add_exhausts("muscle", -hL - 0.2, 1.5, (-5.8, 5.8), mats)
    merge_and_export("hero_cyber_muscle.glb")


def build_hero_suv():
    """Sculpted Executive Luxury SUV (San Bohr Sovereign SUV)."""
    clear_scene()
    mats = make_vehicle_mats()
    L, W = 60.0, 28.0
    hL, hW = L * 0.5, W * 0.5

    body_stations = [
        (-hL + 0.5, hW * 0.88, hW * 0.96, hW * 0.88, 1.8, 5.4, 8.8, 0.35),
        (-hL + 6.0, hW * 0.94, hW * 1.01, hW * 0.92, 1.2, 5.8, 9.2, 0.42),
        (0.0, hW * 0.94, hW * 1.00, hW * 0.92, 1.2, 5.6, 9.1, 0.42),
        (hL * 0.38, hW * 0.94, hW * 1.01, hW * 0.90, 1.3, 5.7, 9.1, 0.48),
        (hL - 4.0, hW * 0.90, hW * 0.97, hW * 0.84, 1.5, 5.4, 8.4, 0.40),
        (hL - 0.3, hW * 0.82, hW * 0.88, hW * 0.74, 1.8, 4.6, 7.2, 0.22),
    ]
    add_lofted_shell("suv_body", body_stations, mats["body_paint"], smooth=True, subdiv=1)

    # Tall executive wrap-around glass cabin
    cabin_stations = [
        (-hL + 2.2, hW * 0.82, hW * 0.76, hW * 0.68, 8.8, 12.6, 15.6, 0.38),
        (-hL * 0.25, hW * 0.84, hW * 0.78, hW * 0.70, 8.6, 13.0, 16.2, 0.45),
        (hL * 0.16, hW * 0.84, hW * 0.78, hW * 0.70, 8.6, 13.0, 16.0, 0.45),
        (hL * 0.38, hW * 0.80, hW * 0.72, hW * 0.62, 8.6, 10.6, 11.6, 0.26),
    ]
    add_lofted_shell("suv_glass", cabin_stations, mats["glass_cabin"], smooth=True, subdiv=1)

    # Flush sculpted SUV roof cap + chrome roof rails + rear roof spoiler
    roof_stations = [
        (-hL + 3.5, hW * 0.68, hW * 0.68, hW * 0.64, 15.2, 15.7, 16.1, 0.32),
        (-hL * 0.20, hW * 0.71, hW * 0.71, hW * 0.67, 15.6, 16.1, 16.5, 0.38),
        (hL * 0.18, hW * 0.69, hW * 0.69, hW * 0.64, 15.4, 15.8, 16.2, 0.32),
    ]
    add_lofted_shell("suv_roof", roof_stations, mats["body_paint"], smooth=True, subdiv=1)

    for sy in (-1, 1):
        add_box(f"roof_rail_{sy}", (-10.5, sy * (hW * 0.58), 16.55), (24.0, 0.65, 0.55), mats["trim_chrome"], bevel=0.14)
        for rx in (-21.0, -10.5, 0.0):
            add_box(f"rail_foot_{sy}_{rx}", (rx, sy * (hW * 0.58), 16.15), (1.4, 0.62, 0.75), mats["trim_dark"])
        add_box(f"run_board_{sy}", (0.0, sy * (hW * 0.96), 1.35), (27.0, 2.2, 0.85), mats["trim_dark"], bevel=0.18)
        add_box(f"run_trim_{sy}", (0.0, sy * (hW * 1.03), 1.45), (26.5, 0.35, 0.42), mats["trim_chrome"])

    posts = []
    for sy in (-1, 1):
        posts.append((hL * 0.35, sy * hW * 0.76, 8.8, hL * 0.16, sy * hW * 0.66, 15.6, 1.05))
        posts.append((-2.0, sy * hW * 0.79, 8.8, -2.0, sy * hW * 0.68, 15.8, 1.1))
        posts.append((-hL + 2.8, sy * hW * 0.78, 9.0, -hL + 4.2, sy * hW * 0.66, 15.5, 1.45))
    add_pillars("suv", posts, mats)

    # Bold chrome executive grille + silver front/rear skid plates + flush rear roof lip
    add_box("suv_grille_bg", (hL - 0.1, 0.0, 5.2), (1.8, W * 0.56, 3.8), mats["trim_dark"], bevel=0.22)
    for gi in range(4):
        add_box(f"suv_slat_{gi}", (hL + 0.65, 0.0, 3.9 + gi * 0.88), (0.55, W * 0.52, 0.32), mats["trim_chrome"])
    add_box("suv_skid_f", (hL - 0.5, 0.0, 1.9), (2.6, W * 0.62, 1.5), mats["trim_chrome"], bevel=0.22)
    add_box("suv_skid_r", (-hL + 0.4, 0.0, 2.0), (2.2, W * 0.74, 1.6), mats["trim_dark"], bevel=0.22)
    add_box("suv_roof_lip", (-hL + 4.4, 0.0, 15.65), (3.4, W * 0.62, 0.72), mats["body_paint"], bevel=0.18)

    # Executive LED headlights + tall vertical luxury SUV taillights + reverse lights
    for sy in (-1, 1):
        add_box(f"s_hl_{sy}", (hL - 0.25, sy * (hW * 0.70), 6.2), (2.2, 4.4, 1.8), mats["headlight_lens"], bevel=0.22)
        add_box(f"s_amb_{sy}", (hL - 0.6, sy * (hW * 0.87), 6.0), (1.4, 1.0, 1.4), mats["amber_lens"], bevel=0.14)
        add_box(f"s_tl_{sy}", (-hL + 0.15, sy * (hW * 0.76), 7.6), (1.3, 2.8, 4.4), mats["taillight_lens"], bevel=0.22)
        add_box(f"s_rev_{sy}", (-hL + 0.10, sy * (hW * 0.46), 6.5), (1.1, 2.4, 1.1), mats["reverse_lens"], bevel=0.14)
    add_box("s_chrome_rear", (-hL + 0.15, 0.0, 7.2), (0.8, W * 0.62, 0.55), mats["trim_chrome"])

    add_wheel_arches("suv", L, W, mats, arch_r=5.45, arch_thick=1.35)
    add_side_mirrors("suv", hL * 0.30, hW * 0.84, 9.8, mats)
    add_exhausts("suv", -hL - 0.15, 1.85, (-6.2, 6.2), mats)
    merge_and_export("hero_suv_luxury.glb")


def build_hero_cruiser_pd():
    """Modern Oshkosh PD Pursuit Interceptor Sedan with heavy bullbar, two-tone doors & LED lightbar."""
    clear_scene()
    mats = make_vehicle_mats()
    L, W = 57.0, 26.0
    hL, hW = L * 0.5, W * 0.5

    # Sleek modern pursuit sedan sculpted lower shell
    body_stations = [
        (-hL + 0.4, hW * 0.84, hW * 0.93, hW * 0.82, 1.2, 4.6, 7.6, 0.40),
        (-hL + 6.5, hW * 0.92, hW * 1.00, hW * 0.88, 0.6, 4.8, 8.0, 0.48),
        (0.0, hW * 0.92, hW * 0.98, hW * 0.88, 0.6, 4.7, 7.8, 0.46),
        (hL * 0.40, hW * 0.92, hW * 1.00, hW * 0.86, 0.6, 4.7, 7.6, 0.48),
        (hL - 4.0, hW * 0.86, hW * 0.93, hW * 0.80, 0.8, 4.2, 6.8, 0.38),
        (hL - 0.2, hW * 0.76, hW * 0.82, hW * 0.68, 1.1, 3.4, 5.4, 0.22),
    ]
    add_lofted_shell("pd_body", body_stations, mats["body_paint"], smooth=True, subdiv=1)

    # Classic crisp white interceptor door panels (side livery)
    for sy in (-1, 1):
        add_box(f"pd_door_panel_{sy}", (-1.5, sy * (hW * 0.96), 4.4), (24.5, 0.75, 5.4), mats["body_secondary"], bevel=0.18)

    # Aerodynamic 4-door pursuit glass cabin + crisp white roof cap
    cabin_stations = [
        (-hL * 0.54, hW * 0.74, hW * 0.66, hW * 0.56, 7.7, 9.8, 11.4, 0.35),
        (-hL * 0.22, hW * 0.78, hW * 0.70, hW * 0.60, 7.5, 10.8, 12.8, 0.42),
        (hL * 0.12, hW * 0.78, hW * 0.70, hW * 0.60, 7.4, 10.7, 12.6, 0.42),
        (hL * 0.34, hW * 0.72, hW * 0.64, hW * 0.52, 7.2, 8.6, 9.5, 0.24),
    ]
    add_lofted_shell("pd_glass", cabin_stations, mats["glass_cabin"], smooth=True, subdiv=1)

    roof_stations = [
        (-hL * 0.36, hW * 0.58, hW * 0.58, hW * 0.54, 12.0, 12.4, 12.8, 0.32),
        (-hL * 0.05, hW * 0.61, hW * 0.61, hW * 0.57, 12.4, 12.8, 13.2, 0.38),
        (hL * 0.15, hW * 0.58, hW * 0.58, hW * 0.53, 12.1, 12.5, 12.8, 0.30),
    ]
    add_lofted_shell("pd_roof", roof_stations, mats["body_secondary"], smooth=True, subdiv=1)

    posts = []
    for sy in (-1, 1):
        posts.append((hL * 0.32, sy * hW * 0.68, 7.5, hL * 0.14, sy * hW * 0.56, 12.5, 0.9))
        posts.append((-1.8, sy * hW * 0.72, 7.6, -1.8, sy * hW * 0.59, 12.8, 0.95))
        posts.append((-hL * 0.48, sy * hW * 0.68, 7.8, -hL * 0.32, sy * hW * 0.56, 12.3, 1.15))
    add_pillars("pd", posts, mats)

    # Heavy-duty front steel pursuit push-bar (bullbar)
    for sy in (-1, 1):
        add_box(f"bull_post_{sy}", (hL + 1.55, sy * 4.8, 3.9), (1.45, 0.95, 5.2), mats["trim_dark"], bevel=0.16)
    add_box("bull_bar_top", (hL + 1.75, 0.0, 5.65), (1.0, 11.4, 0.82), mats["trim_dark"], bevel=0.14)
    add_box("bull_bar_mid", (hL + 1.85, 0.0, 3.65), (1.0, 11.4, 0.82), mats["trim_dark"], bevel=0.14)

    # Rooftop sculpted aerodynamic LED lightbar (siren_red + siren_blue linked to flashing siren!)
    add_box("lb_mount", (-1.5, 0.0, 13.55), (3.2, 13.8, 0.7), mats["trim_dark"], bevel=0.15)
    add_box("lb_center", (-1.5, 0.0, 14.35), (2.7, 2.2, 1.25), mats["trim_chrome"], bevel=0.18)
    add_box("lb_red", (-1.5, -4.1, 14.35), (2.75, 5.6, 1.25), mats["siren_red"], bevel=0.22, smooth=True)
    add_box("lb_blue", (-1.5, 4.1, 14.35), (2.75, 5.6, 1.25), mats["siren_blue"], bevel=0.22, smooth=True)

    # Front grille, rear pursuit spoiler, headlights, full-width police racetrack taillights & reverse lamps
    add_box("pd_grille", (hL - 0.1, 0.0, 3.9), (1.6, W * 0.54, 2.4), mats["trim_dark"], bevel=0.2)
    add_box("pd_spoiler", (-hL + 1.6, 0.0, 8.35), (2.4, W * 0.78, 0.85), mats["trim_dark"], bevel=0.16)
    for sy in (-1, 1):
        add_box(f"pd_hl_{sy}", (hL - 0.35, sy * (hW * 0.66), 4.45), (2.0, 4.2, 1.5), mats["headlight_lens"], bevel=0.18)
        add_box(f"pd_amb_{sy}", (hL - 0.65, sy * (hW * 0.84), 4.35), (1.3, 1.0, 1.2), mats["amber_lens"], bevel=0.12)
        add_box(f"pd_tl_{sy}", (-hL + 0.2, sy * (hW * 0.55), 5.65), (1.1, W * 0.34, 1.55), mats["taillight_lens"], bevel=0.16)
        add_box(f"pd_rev_{sy}", (-hL + 0.15, sy * (hW * 0.16), 5.65), (1.05, W * 0.12, 1.15), mats["reverse_lens"], bevel=0.12)
    add_box("pd_tl_housing", (-hL + 0.5, 0.0, 5.65), (1.15, W * 0.86, 2.15), mats["trim_dark"], bevel=0.18)

    add_wheel_arches("pd", L, W, mats, arch_r=5.25)
    add_side_mirrors("pd", hL * 0.26, hW * 0.82, 8.2, mats)
    add_exhausts("pd", -hL - 0.1, 1.5, (-5.4, 5.4), mats)
    merge_and_export("hero_cruiser_pd.glb")


if __name__ == "__main__":
    build_hero_coupe()
    build_hero_muscle()
    build_hero_suv()
    build_hero_cruiser_pd()
    print("All 4 sculpted mid-poly hero vehicles generated successfully!")
