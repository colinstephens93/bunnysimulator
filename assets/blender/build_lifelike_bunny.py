"""
Hannah's Bunny Simulator — Next-Generation Lifelike Netherland Dwarf Bunny Generator (v2)
========================================================================================
Reproducible, 100% original Blender 5.2+ Python (bpy + numpy) character pipeline.

Outputs:
  - assets/blender/bunny-lifelike.blend  (editable artist source with rig, morphs, textures)
  - public/bunny-lifelike.glb            (optimized game-ready glTF 2.0 binary)

Coordinate convention (matching bunny.glb / src/components/bunny/model.js):
  - Blender Z-up, bunny faces +Y, paws rest on Z = 0, bunny's left is -X, right is +X.
  - glTF export with export_yup=True maps (x, y, z)_B -> (x, z, -y)_glTF:
    bunny faces -Z in glTF, and model.js rotates model.rotation.y = Math.PI to face +Z.
"""

import os
import math
import time
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler
from mathutils.kdtree import KDTree

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_BLEND = os.path.join(REPO_ROOT, "assets", "blender", "bunny-lifelike.blend")
OUT_GLB = os.path.join(REPO_ROOT, "public", "bunny-lifelike.glb")

# Refined Netherland Dwarf anatomical landmarks (Blender Z-up, facing +Y, floor Z=0)
# Compact, rounded head with tucked lateral-forward expressive eyes and short cute muzzle!
EYE_L_POS = np.array([-0.075, 0.156, 0.312], dtype=np.float32)
EYE_R_POS = np.array([ 0.075, 0.156, 0.312], dtype=np.float32)
EYE_RADIUS = 0.0275
EYE_GAZE_L = np.array([-0.46, 0.87, 0.14], dtype=np.float32)
EYE_GAZE_L /= np.linalg.norm(EYE_GAZE_L)
EYE_GAZE_R = np.array([ 0.46, 0.87, 0.14], dtype=np.float32)
EYE_GAZE_R /= np.linalg.norm(EYE_GAZE_R)

NOSE_POS = np.array([0.0, 0.206, 0.282], dtype=np.float32)
HEAD_CENTER = np.array([0.0, 0.095, 0.305], dtype=np.float32)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24


# ---------------------------------------------------------------------------
# 1. Smooth Parametric Anatomical Sub-Meshes -> Voxel Remesh -> Organic Sculpt
# ---------------------------------------------------------------------------

def add_ellipsoid_to_bm(bm, center, radii, rot=(0, 0, 0), u_segs=28, v_segs=18):
    mat = Matrix.Translation(Vector(center)) @ Euler(rot, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((radii[0], radii[1], radii[2], 1.0))
    bmesh.ops.create_uvsphere(bm, u_segments=u_segs, v_segments=v_segs, radius=1.0, matrix=mat)


def add_capsule_to_bm(bm, p0, p1, r0, r1, rings=14, segs=22):
    """Smooth tapered capsule between p0 and p1."""
    v0 = Vector(p0)
    v1 = Vector(p1)
    axis = (v1 - v0)
    length = axis.length
    if length < 1e-6:
        return
    z_dir = axis.normalized()
    ref = Vector((1, 0, 0)) if abs(z_dir.x) < 0.8 else Vector((0, 1, 0))
    x_dir = z_dir.cross(ref).normalized()
    y_dir = z_dir.cross(x_dir).normalized()

    grid = []
    # Hemisphere bottom + shaft + hemisphere top
    total_steps = rings + 8
    for i in range(total_steps + 1):
        u = i / total_steps
        if u < 0.2:
            a = (u / 0.2) * (math.pi * 0.5)
            center = v0 - z_dir * (math.cos(a) * r0)
            rad = math.sin(a) * r0
        elif u > 0.8:
            a = ((u - 0.8) / 0.2) * (math.pi * 0.5)
            center = v1 + z_dir * (math.sin(a) * r1)
            rad = math.cos(a) * r1
        else:
            t = (u - 0.2) / 0.6
            center = v0.lerp(v1, t)
            rad = r0 * (1.0 - t) + r1 * t
        rad = max(rad, 0.0004)
        ring = []
        for s in range(segs):
            ang = (s / segs) * math.tau
            pt = center + (x_dir * math.cos(ang) + y_dir * math.sin(ang)) * rad
            ring.append(bm.verts.new(pt))
        grid.append(ring)

    for i in range(len(grid) - 1):
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((grid[i][s], grid[i][sn], grid[i + 1][sn], grid[i + 1][s]))
    # Cap ends
    bm.faces.new(list(reversed(grid[0])))
    bm.faces.new(grid[-1])


def add_sculpted_ear_to_bm(bm, sx):
    """
    Build a silky-smooth, anatomically authentic Netherland Dwarf rabbit ear:
    - Compact, rounded leaf/spoon profile (zero lumps!)
    - Gently cupped concave inner front surface with thick soft rolled edges
    - Smoothly rooted into the upper skull
    """
    # Subtle natural asymmetry between L and R ears
    yaw_out = sx * (0.20 if sx < 0 else 0.23)
    tilt_back = -0.26 if sx < 0 else -0.29
    tilt_out = sx * (0.22 if sx < 0 else 0.25)

    base = Vector((sx * 0.044, 0.056, 0.372))
    length = 0.205  # compact cute Netherland Dwarf ears (tip around Z ~ 0.57)

    # Local ear coordinate frame: +L = up along ear, +F = inner ear front face, +W = ear width
    rot_m = Euler((tilt_back, tilt_out, -yaw_out), 'XYZ').to_matrix()
    e_up = (rot_m @ Vector((0, 0, 1))).normalized()
    e_fwd = (rot_m @ Vector((0, 1, 0))).normalized()
    e_side = (rot_m @ Vector((1, 0, 0))).normalized()

    v_rings = 24
    u_segs = 28
    grid = []

    for vi in range(v_rings + 1):
        t = vi / v_rings  # 0 = embedded in skull, 1 = rounded soft ear tip
        # Graceful gentle backward curve along ear length
        bend = math.sin(t * math.pi) * 0.010
        center = base + e_up * (t * length) + e_fwd * bend

        # Almond-leaf width profile: slightly narrower at root, plump in middle, softly rounded tip
        if t < 0.15:
            w_env = 0.62 + 0.38 * math.sin((t / 0.15) * math.pi * 0.5)
        else:
            u_tip = (t - 0.15) / 0.85
            w_env = math.pow(max(0.001, math.sin(math.acos(min(0.999, (u_tip * 2.0 - 0.72) / 1.28)))), 0.78)
        if t > 0.94:
            w_env *= max(0.05, math.cos(((t - 0.94) / 0.06) * math.pi * 0.48))

        half_w = 0.037 * w_env
        thick_back = 0.019 * (0.45 + 0.55 * w_env) * (1.0 - 0.35 * t)
        # Concave inner-ear scoop depth (strongest in middle 20%..80% of ear!)
        cup_env = math.sin(np.clip((t - 0.10) / 0.82, 0.0, 1.0) * math.pi)

        ring = []
        for ui in range(u_segs):
            ang = (ui / u_segs) * math.tau  # 0 = +side, pi/2 = +fwd (inner ear), pi = -side, 3pi/2 = -fwd (back of ear)
            ca = math.cos(ang)
            sa = math.sin(ang)

            lx = ca * half_w
            if sa > 0.0:
                # Front (inner) face: rolled thick margins near |ca|~1, gently concave scoop near ca~0!
                rim_roll = math.pow(abs(ca), 1.6)
                scoop = (1.0 - rim_roll) * cup_env * 0.0115
                ly = sa * (thick_back * 0.68) - scoop
            else:
                # Smooth convex furry back of ear
                ly = sa * thick_back * 1.15

            pt = center + e_side * lx + e_fwd * ly
            ring.append(bm.verts.new(pt))
        grid.append(ring)

    for vi in range(v_rings):
        for ui in range(u_segs):
            un = (ui + 1) % u_segs
            bm.faces.new((grid[vi][ui], grid[vi][un], grid[vi + 1][un], grid[vi + 1][ui]))

    # Cap root & soft rounded tip
    tip_c = bm.verts.new(base + e_up * (length + 0.004))
    for ui in range(u_segs):
        un = (ui + 1) % u_segs
        bm.faces.new((grid[-1][ui], grid[-1][un], tip_c))
    root_c = bm.verts.new(base - e_up * 0.008)
    for ui in range(u_segs):
        un = (ui + 1) % u_segs
        bm.faces.new((grid[0][un], grid[0][ui], root_c))


def build_base_body_mesh():
    t0 = time.time()
    bm = bmesh.new()

    # =========================================================================
    # HEAD — Authentic cute Netherland Dwarf: smooth broad dome, full soft cheeks,
    # gentle sloping brow, short delicate rounded muzzle (zero forehead notch!)
    # =========================================================================
    # Single unified rounded cranium dome
    add_ellipsoid_to_bm(bm, (0.0, 0.100, 0.312), (0.106, 0.110, 0.098))
    # Smoothly blended brow bridge sloping down toward nose (no step!)
    add_capsule_to_bm(bm, (0.0, 0.112, 0.336), (0.0, 0.172, 0.294), 0.072, 0.044)
    # Full soft rounded cheeks integrated smoothly into skull
    add_ellipsoid_to_bm(bm, (-0.056, 0.128, 0.274), (0.068, 0.076, 0.058), rot=(0.06, 0.10, -0.15))
    add_ellipsoid_to_bm(bm, ( 0.057, 0.129, 0.275), (0.069, 0.076, 0.058), rot=(0.06, -0.09, 0.14))
    # Soft rounded lower jowl
    add_ellipsoid_to_bm(bm, (0.0, 0.116, 0.254), (0.084, 0.078, 0.054))
    # Cute plump whisker pads & delicate chin
    add_ellipsoid_to_bm(bm, (-0.020, 0.186, 0.274), (0.032, 0.032, 0.026))
    add_ellipsoid_to_bm(bm, ( 0.020, 0.186, 0.274), (0.032, 0.032, 0.026))
    add_ellipsoid_to_bm(bm, (0.0, 0.176, 0.256), (0.032, 0.030, 0.022))

    # =========================================================================
    # SEAMLESS SMOOTH NECK & PLUSH CHEST RUFF (single continuous curve — zero tire creases!)
    # =========================================================================
    add_capsule_to_bm(bm, (0.0, 0.076, 0.258), (0.0, 0.088, 0.112), 0.086, 0.098)
    add_ellipsoid_to_bm(bm, (0.0, 0.092, 0.172), (0.098, 0.096, 0.102))

    # =========================================================================
    # COMPACT PEAR-SHAPED SEATED RABBIT TORSO & ARCHED HAUNCHES
    # =========================================================================
    # Continuous smooth spine from shoulders over mid-back to plump rounded rump
    add_capsule_to_bm(bm, (0.0, 0.035, 0.182), (0.0, -0.105, 0.142), 0.102, 0.126)
    add_ellipsoid_to_bm(bm, (0.0, -0.116, 0.122), (0.128, 0.114, 0.104))
    # Solid lower belly resting close to the quilt (100% watertight, zero hollow gap)
    add_ellipsoid_to_bm(bm, (0.0, -0.024, 0.068), (0.110, 0.146, 0.064))

    # Tucked rounded thighs / haunches + grounded hind feet (bottom strictly at Z = 0.0!)
    for sx in (-1.0, 1.0):
        add_ellipsoid_to_bm(bm, (sx * 0.084, -0.090, 0.096), (0.068, 0.100, 0.082), rot=(0.18, 0, sx * 0.16))
        add_ellipsoid_to_bm(bm, (sx * 0.078, -0.040, 0.062), (0.054, 0.080, 0.056))
        # Grounded hind foot (center z=0.024, radius=0.022 -> bottom at z=0.002)
        add_capsule_to_bm(bm, (sx * 0.080, -0.072, 0.024), (sx * 0.074, 0.032, 0.022), 0.023, 0.021)

    # =========================================================================
    # DELICATE FRONT LEGS & GROUNDED PAWS (planted firmly on Z = 0.002!)
    # =========================================================================
    for sx in (-1.0, 1.0):
        # Smooth upper arm flowing naturally out of fluffy chest
        add_capsule_to_bm(bm, (sx * 0.056, 0.082, 0.142), (sx * 0.044, 0.108, 0.054), 0.042, 0.030)
        # Cute rounded front paw planted firmly at Z = 0.0 (accounts for Smooth shrinkage)
        add_capsule_to_bm(bm, (sx * 0.044, 0.108, 0.054), (sx * 0.040, 0.126, 0.012), 0.028, 0.023)
        add_ellipsoid_to_bm(bm, (sx * 0.040, 0.144, 0.013), (0.027, 0.038, 0.022), rot=(0, 0, -sx * 0.08))

    # =========================================================================
    # FLUFFY UPTURNED COTTON TAIL
    # =========================================================================
    add_ellipsoid_to_bm(bm, (0.0, -0.202, 0.102), (0.054, 0.058, 0.052), rot=(0.35, 0, 0))
    add_ellipsoid_to_bm(bm, (0.0, -0.226, 0.128), (0.040, 0.044, 0.042))

    # =========================================================================
    # SILKY-SMOOTH SCULPTED NETHERLAND DWARF EARS (zero lumps!)
    # =========================================================================
    add_sculpted_ear_to_bm(bm, -1.0)
    add_sculpted_ear_to_bm(bm,  1.0)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("BunnyRaw")
    bm.to_mesh(mesh)
    bm.free()

    body = bpy.data.objects.new("Bunny", mesh)
    bpy.context.collection.objects.link(body)
    bpy.context.view_layer.objects.active = body
    body.select_set(True)

    # High-resolution seamless Voxel Remesh fuses head, cheeks, chest, paws, tail & smooth ears into ONE watertight mesh!
    body.data.remesh_voxel_size = 0.0052
    body.data.remesh_voxel_adaptivity = 0.0
    bpy.ops.object.voxel_remesh()

    # Smooth modifier polishes transitions into soft organic bunny curves
    sm = body.modifiers.new("Smooth", 'SMOOTH')
    sm.factor = 0.52
    sm.iterations = 6
    bpy.ops.object.modifier_apply(modifier=sm.name)

    # Fine anatomical sculpting (eye socket recesses, Y-nose, philtrum, paw toes, flat ground sole)
    sculpt_anatomical_details(body)

    # Decimate cleanly to mobile-friendly hero budget (~9,200 tris)
    cur_tris = sum(len(p.vertices) - 2 for p in body.data.polygons)
    target_tris = 9200
    if cur_tris > target_tris:
        dec = body.modifiers.new("Decimate", 'DECIMATE')
        dec.decimate_type = 'COLLAPSE'
        dec.ratio = target_tris / float(cur_tris)
        dec.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=dec.name)

    mesh = body.data
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()

    final_tris = sum(len(p.vertices) - 2 for p in mesh.polygons)
    print(f"[Body] Built silky organic Netherland Dwarf mesh: {len(mesh.vertices)} verts, {final_tris} tris ({time.time()-t0:.2f}s)")
    return body


def sculpt_anatomical_details(body):
    """Carve crisp anatomical details on the high-res remeshed bunny before decimation."""
    mesh = body.data
    n = len(mesh.vertices)
    coords = np.empty(n * 3, dtype=np.float32)
    mesh.vertices.foreach_get("co", coords)
    v = coords.reshape((n, 3))

    # 1. Clean ground contact: paws & underside rest gently on Z = 0.001
    min_z = float(v[:, 2].min())
    v[:, 2] -= min_z
    low_mask = v[:, 2] < 0.010
    v[low_mask, 2] = v[low_mask, 2] * 0.35 + 0.001
    v[:, 2] = np.maximum(v[:, 2], 0.001)

    # 2. Carve deep, clean anatomical eye sockets so the glossy dark eyes shine unobstructed!
    for eye_p, gaze in ((EYE_L_POS, EYE_GAZE_L), (EYE_R_POS, EYE_GAZE_R)):
        rel = v - eye_p
        proj = np.sum(rel * gaze, axis=1)
        perp = np.linalg.norm(rel - proj[:, None] * gaze, axis=1)
        in_socket = (proj > -0.015) & (perp < EYE_RADIUS * 1.25)
        socket_w = np.exp(-((perp / (EYE_RADIUS * 1.05)) ** 2.4)) * np.clip((proj + 0.015) / 0.020, 0.0, 1.0)
        # Push socket cleanly behind the eye center so the entire front cornea dome gleams openly!
        recess_target = eye_p - gaze * 0.014 + (rel - proj[:, None] * gaze)
        blend = np.where(in_socket, np.clip(socket_w * 0.96, 0.0, 0.98), 0.0)[:, None]
        v = v * (1.0 - blend) + recess_target * blend

    # 3. Delicate velvety pink nose pad & cute Y-shaped rabbit split upper lip (philtrum)
    d_nose = v - NOSE_POS
    r_nose = np.linalg.norm(d_nose * np.array([1.25, 1.0, 1.35]), axis=1)
    v[:, 1] += np.exp(-((r_nose / 0.016) ** 2)) * 0.0065

    ax = np.abs(v[:, 0])
    in_mouth = (v[:, 1] > NOSE_POS[1] - 0.030) & (v[:, 2] > NOSE_POS[2] - 0.036) & (v[:, 2] < NOSE_POS[2] + 0.006) & (ax < 0.030)
    cleft_v = np.exp(-((ax / 0.0032) ** 2)) * np.exp(-(((v[:, 2] - (NOSE_POS[2] - 0.012)) / 0.009) ** 2))
    y_branch = np.abs((v[:, 2] - (NOSE_POS[2] - 0.019)) + 0.38 * ax)
    cleft_y = np.exp(-((y_branch / 0.0032) ** 2)) * np.exp(-((ax / 0.016) ** 2))
    mouth_indent = np.where(in_mouth, np.maximum(cleft_v, cleft_y * 0.85) * 0.0052, 0.0)
    v[:, 1] -= mouth_indent

    # 4. Cute subtle front-paw toe indentations (3 soft visible toes per paw!)
    for sx in (-1.0, 1.0):
        px = sx * 0.042
        py = 0.155
        for tx in (-0.008, 0.008):
            dx = v[:, 0] - (px + tx)
            dy = v[:, 1] - py
            dz = v[:, 2] - 0.016
            toe_mask = (v[:, 1] > 0.125) & (v[:, 2] < 0.034) & (np.abs(v[:, 0] - px) < 0.030)
            groove = np.exp(-((dx / 0.0028) ** 2) - ((dy / 0.018) ** 2) - ((dz / 0.014) ** 2))
            v[:, 1] -= np.where(toe_mask, groove * 0.0040, 0.0)
            v[:, 2] -= np.where(toe_mask, groove * 0.0020, 0.0)

    mesh.vertices.foreach_set("co", v.ravel())
    mesh.update()


# ---------------------------------------------------------------------------
# 2. Flush Anatomical Furry Eyelids (Tucked Inside Socket When Open!)
# ---------------------------------------------------------------------------

def create_eyelid_meshes_and_join(body):
    """
    Create tight, flush anatomical upper & lower eyelid hoods hugging the glossy
    cornea sphere closely (r = EYE_RADIUS + 0.0014). At rest (open), they sit
    tucked neatly along the socket rim so the big dark rabbit eyes shine cleanly
    with ZERO protruding visor! During Blink_L/R or Squint_Happy, they sweep
    smoothly across the spherical eye surface!
    """
    lid_objs = []
    for side, sx, eye_p, gaze_np in (("L", -1.0, EYE_L_POS, EYE_GAZE_L), ("R", 1.0, EYE_R_POS, EYE_GAZE_R)):
        out_dir = Vector(gaze_np).normalized()
        world_up = Vector((0.0, 0.0, 1.0))
        right_dir = out_dir.cross(world_up).normalized()
        up_dir = right_dir.cross(out_dir).normalized()

        for part in ("Upper", "Lower"):
            bm = bmesh.new()
            u_segs = 18
            v_segs = 5
            r_lid = EYE_RADIUS + 0.0015
            verts_grid = []
            for vi in range(v_segs + 1):
                vt = vi / v_segs  # 0 = deep socket root, 1 = delicate lash rim
                row = []
                for ui in range(u_segs + 1):
                    ut = (ui / u_segs) * 2.0 - 1.0  # -1..+1 horizontal across eye
                    az = ut * 1.18
                    if part == "Upper":
                        # Open rest: tucked gracefully high above the iris (0.94..1.40 rad) so big round eyes shine!
                        el_root = 1.42
                        el_edge = 0.90 + 0.16 * (ut * ut)
                    else:
                        el_root = -1.35
                        el_edge = -0.94 - 0.14 * (ut * ut)
                    el = el_root * (1.0 - vt) + el_edge * vt
                    # Flush spherical radius (tapers slightly inward at root to embed inside skull)
                    rad = r_lid - (1.0 - vt) * 0.0012
                    local = (
                        out_dir * (math.cos(el) * math.cos(az) * rad) +
                        right_dir * (math.cos(el) * math.sin(az) * rad) +
                        up_dir * (math.sin(el) * rad)
                    )
                    row.append(bm.verts.new(Vector(eye_p) + local))
                verts_grid.append(row)

            for vi in range(v_segs):
                for ui in range(u_segs):
                    a = verts_grid[vi][ui]
                    b = verts_grid[vi][ui + 1]
                    c = verts_grid[vi + 1][ui + 1]
                    d = verts_grid[vi + 1][ui]
                    if part == "Upper":
                        bm.faces.new((a, b, c, d))
                    else:
                        bm.faces.new((d, c, b, a))

            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            lid_mesh = bpy.data.meshes.new(f"Lid_{side}_{part}")
            bm.to_mesh(lid_mesh)
            bm.free()
            lid_mesh.polygons.foreach_set("use_smooth", [True] * len(lid_mesh.polygons))
            lid_obj = bpy.data.objects.new(f"Lid_{side}_{part}", lid_mesh)
            bpy.context.collection.objects.link(lid_obj)

            vg = lid_obj.vertex_groups.new(name=f"__LID_{side}_{part}")
            for i in range(len(lid_mesh.vertices)):
                vi = i // (u_segs + 1)
                vt = vi / v_segs
                vg.add([i], float(vt), 'REPLACE')
            lid_objs.append(lid_obj)

    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    for o in lid_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    return body


# ---------------------------------------------------------------------------
# 3. Clean UV Unwrap + Rich Warm Cream-Fawn 1024x1024 Directional Fur PBR Maps
# ---------------------------------------------------------------------------

def unwrap_mesh(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.008, area_weight=0.0, correct_aspect=True, scale_to_bounds=True)
    bpy.ops.object.mode_set(mode='OBJECT')


def hash3_noise(x, y, z):
    xi = np.floor(x).astype(np.int32)
    yi = np.floor(y).astype(np.int32)
    zi = np.floor(z).astype(np.int32)
    xf = x - xi
    yf = y - yi
    zf = z - zi
    u = xf * xf * (3.0 - 2.0 * xf)
    v = yf * yf * (3.0 - 2.0 * yf)
    w = zf * zf * (3.0 - 2.0 * zf)

    def h(ix, iy, iz):
        n = (ix * 374761393 + iy * 668265263 + iz * 2147483647) & 0x7FFFFFFF
        n = (n ^ (n >> 13)) * 1274126177
        n = (n ^ (n >> 16)) & 0x7FFFFFFF
        return n.astype(np.float32) / 2147483647.0

    c000 = h(xi,     yi,     zi); c100 = h(xi + 1, yi,     zi)
    c010 = h(xi,     yi + 1, zi); c110 = h(xi + 1, yi + 1, zi)
    c001 = h(xi,     yi,     zi + 1); c101 = h(xi + 1, yi,     zi + 1)
    c011 = h(xi,     yi + 1, zi + 1); c111 = h(xi + 1, yi + 1, zi + 1)

    x00 = c000 * (1.0 - u) + c100 * u; x10 = c010 * (1.0 - u) + c110 * u
    x01 = c001 * (1.0 - u) + c101 * u; x11 = c011 * (1.0 - u) + c111 * u
    y0 = x00 * (1.0 - v) + x10 * v;    y1 = x01 * (1.0 - v) + x11 * v
    return y0 * (1.0 - w) + y1 * w


def linear_to_srgb(lin):
    lin = np.clip(lin, 0.0, 1.0)
    return np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(lin, 1.0 / 2.4) - 0.055)


def anatomical_coat_and_flow(P, N):
    """
    Calibrated linear-space PBR coat colors for a warm, huggable cream-fawn
    Netherland Dwarf rabbit (designed for ACES Filmic tone mapping in Three.js!).
    """
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    ax = np.abs(x)

    # Calibrated LINEAR RGB (rich warm biscuit-fawn Netherland Dwarf coat with soft ivory markings)
    col_ivory  = np.array([0.80, 0.72, 0.62], dtype=np.float32)  # soft warm ivory cheeks, bib, belly, paws, tail
    col_cream  = np.array([0.60, 0.45, 0.32], dtype=np.float32)  # rich warm biscuit-cream main coat
    col_fawn   = np.array([0.40, 0.26, 0.15], dtype=np.float32)  # warm toasted fawn crown, saddle, outer ears
    col_dark   = np.array([0.19, 0.11, 0.06], dtype=np.float32)  # warm espresso eye-rim & ear-edge ticking
    col_ear_pk = np.array([0.74, 0.34, 0.33], dtype=np.float32)  # soft rosy-peach inner ear skin
    col_nose   = np.array([0.76, 0.30, 0.35], dtype=np.float32)  # adorable velvety pink nose leather

    def sstep(edge0, edge1, val):
        t = np.clip((val - edge0) / (edge1 - edge0 if abs(edge1 - edge0) > 1e-6 else 1e-6), 0.0, 1.0)
        return t * t * (3.0 - 2.0 * t)

    # Dorsal warm fawn markings (crown, nose-bridge blaze border, back saddle, rump, outer ears)
    crown = np.exp(-((x / 0.088) ** 2) - (((y - 0.095) / 0.095) ** 2) - (((z - 0.368) / 0.072) ** 2))
    back_saddle = np.exp(-((x / 0.112) ** 2) - (((y + 0.055) / 0.145) ** 2) - (((z - 0.225) / 0.105) ** 2))
    ear_outer_fawn = sstep(0.365, 0.440, z) * sstep(0.35, -0.15, N[:, 1])
    fawn_mask = np.clip(crown * 0.72 + back_saddle * 0.80 + ear_outer_fawn * 0.65, 0.0, 1.0)

    # Soft warm ivory areas (cheeks, muzzle, eye rings, chest bib, paws, belly, cotton tail!)
    cheeks = (
        np.exp(-(((ax - 0.048) / 0.062) ** 2) - (((y - 0.155) / 0.064) ** 2) - (((z - 0.264) / 0.046) ** 2))
        + np.exp(-((x / 0.046) ** 2) - (((y - 0.188) / 0.048) ** 2) - (((z - 0.264) / 0.040) ** 2))
    )
    chest_bib = np.exp(-((x / 0.074) ** 2) - (((y - 0.118) / 0.075) ** 2) - (((z - 0.150) / 0.095) ** 2))
    belly = sstep(0.095, 0.020, z) * sstep(0.18, -0.04, y)
    paws = sstep(0.060, 0.012, z) * sstep(0.05, 0.13, y)
    tail_puff = np.exp(-((x / 0.062) ** 2) - (((y + 0.205) / 0.065) ** 2) - (((z - 0.110) / 0.065) ** 2))

    d_eye_l = np.linalg.norm(P - EYE_L_POS, axis=1)
    d_eye_r = np.linalg.norm(P - EYE_R_POS, axis=1)
    d_eye = np.minimum(d_eye_l, d_eye_r)
    eye_ring = np.exp(-(((d_eye - 0.036) / 0.012) ** 2)) * 0.50

    ivory_mask = np.clip(cheeks * 0.85 + chest_bib * 0.88 + belly * 0.78 + paws * 0.90 + tail_puff * 0.92 + eye_ring, 0.0, 1.0)

    base_col = col_cream[None, :] * (1.0 - fawn_mask[:, None]) + col_fawn[None, :] * fawn_mask[:, None]
    base_col = base_col * (1.0 - ivory_mask[:, None]) + col_ivory[None, :] * ivory_mask[:, None]

    # --- Ears: rich toasted-fawn outer tips + clear soft peachy-pink concave inner ear ---
    ear_h = sstep(0.370, 0.435, z)
    ear_tip = ear_h * sstep(0.495, 0.575, z)
    # Inner ear faces forward (+Y) and slightly inward toward centerline
    inward_n = N[:, 1] * 0.86 - np.sign(x) * N[:, 0] * 0.38
    inner_ear = ear_h * sstep(0.24, 0.58, inward_n) * sstep(0.568, 0.505, z)
    inner_rim = ear_h * sstep(0.04, 0.30, inward_n) * (1.0 - inner_ear)

    base_col = base_col * (1.0 - ear_tip[:, None] * 0.48) + col_dark[None, :] * (ear_tip[:, None] * 0.48)
    base_col = base_col * (1.0 - inner_rim[:, None] * 0.55) + col_ivory[None, :] * (inner_rim[:, None] * 0.55)
    base_col = base_col * (1.0 - inner_ear[:, None] * 0.92) + col_ear_pk[None, :] * (inner_ear[:, None] * 0.92)

    # --- Warm dark lash-line fur contour around eyes (frames dark eyes expressively!) ---
    lash = np.exp(-(((d_eye - (EYE_RADIUS + 0.0022)) / 0.0040) ** 2)) * 0.58
    base_col = base_col * (1.0 - lash[:, None]) + col_dark[None, :] * lash[:, None]

    # --- Velvety pink nose pad & delicate philtrum Y-line ---
    r_nose = np.linalg.norm((P - NOSE_POS) * np.array([1.22, 0.92, 1.48]), axis=1)
    nose_mask = (1.0 - sstep(0.011, 0.019, r_nose)) * sstep(0.184, 0.196, y)
    base_col = base_col * (1.0 - nose_mask[:, None] * 0.94) + col_nose[None, :] * (nose_mask[:, None] * 0.94)

    phil_line = (
        np.exp(-((ax / 0.0028) ** 2)) *
        np.exp(-(((z - (NOSE_POS[2] - 0.013)) / 0.009) ** 2)) *
        sstep(0.180, 0.194, y)
    )
    y_smile = (
        np.exp(-((((z - (NOSE_POS[2] - 0.019)) + 0.38 * ax) / 0.0026) ** 2)) *
        np.exp(-((ax / 0.015) ** 2)) *
        sstep(0.180, 0.194, y)
    )
    mouth_mark = np.clip(np.maximum(phil_line, y_smile * 0.85), 0.0, 1.0)
    base_col = base_col * (1.0 - mouth_mark[:, None] * 0.34) + col_dark[None, :] * (mouth_mark[:, None] * 0.34)

    # --- Anatomical 3D Fur Flow Direction F(P) ---
    F = np.zeros_like(P)
    F[:, 0] = x * 0.42
    F[:, 1] = -0.86
    F[:, 2] = -0.32
    on_head = sstep(0.22, 0.27, z) * sstep(0.39, 0.34, z)
    head_dir = P - NOSE_POS
    head_dir /= np.maximum(np.linalg.norm(head_dir, axis=1, keepdims=True), 1e-5)
    F = F * (1.0 - on_head[:, None]) + head_dir * on_head[:, None]

    ear_flow = np.zeros_like(P)
    ear_flow[:, 0] = np.sign(x) * 0.20
    ear_flow[:, 1] = -0.24
    ear_flow[:, 2] = 0.95
    F = F * (1.0 - ear_h[:, None]) + ear_flow * ear_h[:, None]

    front_leg = sstep(0.04, 0.11, y) * sstep(0.21, 0.11, z)
    leg_flow = np.tile(np.array([0.0, 0.14, -0.99], dtype=np.float32), (len(P), 1))
    F = F * (1.0 - front_leg[:, None]) + leg_flow * front_leg[:, None]

    F_tan = F - np.sum(F * N, axis=1, keepdims=True) * N
    F_tan /= np.maximum(np.linalg.norm(F_tan, axis=1, keepdims=True), 1e-5)

    # --- Soft Anatomical Ambient Occlusion ---
    ao = np.ones(len(P), dtype=np.float32)
    ao -= 0.12 * np.exp(-((x / 0.062) ** 2) - (((y - 0.132) / 0.042) ** 2) - (((z - 0.215) / 0.030) ** 2))
    ao -= 0.20 * np.exp(-(((d_eye - (EYE_RADIUS + 0.002)) / 0.007) ** 2))
    ao -= 0.22 * inner_ear * sstep(0.54, 0.40, z)
    ao -= 0.22 * sstep(0.038, 0.003, z)
    ao -= 0.14 * np.exp(-((x / 0.025) ** 2) - (((y - 0.128) / 0.042) ** 2) - (((z - 0.038) / 0.032) ** 2))
    ao = np.clip(ao, 0.52, 1.0)

    # --- Roughness ---
    rough = np.full(len(P), 0.90, dtype=np.float32)
    rough = rough * (1.0 - inner_ear) + 0.74 * inner_ear
    rough = rough * (1.0 - nose_mask) + 0.50 * nose_mask
    fur_strength = np.clip(1.0 - nose_mask * 0.94 - inner_ear * 0.70, 0.06, 1.0)

    return base_col, F_tan, ao, rough, fur_strength


def bake_fur_pbr_maps(body, res=1024):
    t0 = time.time()
    mesh = body.data
    mesh.calc_loop_triangles()
    uv_layer = mesh.uv_layers.active.data

    n_verts = len(mesh.vertices)
    v_pos = np.empty(n_verts * 3, dtype=np.float32)
    v_nor = np.empty(n_verts * 3, dtype=np.float32)
    mesh.vertices.foreach_get("co", v_pos)
    mesh.vertices.foreach_get("normal", v_nor)
    v_pos = v_pos.reshape((n_verts, 3))
    v_nor = v_nor.reshape((n_verts, 3))

    pos_buf = np.zeros((res, res, 3), dtype=np.float32)
    nor_buf = np.zeros((res, res, 3), dtype=np.float32)
    tan_buf = np.zeros((res, res, 3), dtype=np.float32)
    bit_buf = np.zeros((res, res, 3), dtype=np.float32)
    mask_buf = np.zeros((res, res), dtype=np.bool_)

    for tri in mesh.loop_triangles:
        vi0, vi1, vi2 = tri.vertices
        li0, li1, li2 = tri.loops
        uv0, uv1, uv2 = uv_layer[li0].uv, uv_layer[li1].uv, uv_layer[li2].uv
        x0, y0 = uv0.x * (res - 1), uv0.y * (res - 1)
        x1, y1 = uv1.x * (res - 1), uv1.y * (res - 1)
        x2, y2 = uv2.x * (res - 1), uv2.y * (res - 1)

        minx = max(0, int(math.floor(min(x0, x1, x2))))
        maxx = min(res - 1, int(math.ceil(max(x0, x1, x2))))
        miny = max(0, int(math.floor(min(y0, y1, y2))))
        maxy = min(res - 1, int(math.ceil(max(y0, y1, y2))))
        if maxx < minx or maxy < miny:
            continue
        denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(denom) < 1e-8:
            continue
        inv_d = 1.0 / denom

        p0, p1, p2 = v_pos[vi0], v_pos[vi1], v_pos[vi2]
        n0, n1, n2 = v_nor[vi0], v_nor[vi1], v_nor[vi2]
        du1, dv1 = uv1.x - uv0.x, uv1.y - uv0.y
        du2, dv2 = uv2.x - uv0.x, uv2.y - uv0.y
        dp1, dp2 = p1 - p0, p2 - p0
        det_uv = du1 * dv2 - du2 * dv1
        if abs(det_uv) > 1e-10:
            inv_uv = 1.0 / det_uv
            T = (dp1 * dv2 - dp2 * dv1) * inv_uv
            B = (dp2 * du1 - dp1 * du2) * inv_uv
            tl, bl = np.linalg.norm(T), np.linalg.norm(B)
            T = T / tl if tl > 1e-7 else np.array([1.0, 0.0, 0.0], dtype=np.float32)
            B = B / bl if bl > 1e-7 else np.array([0.0, 1.0, 0.0], dtype=np.float32)
        else:
            T = np.array([1.0, 0.0, 0.0], dtype=np.float32)
            B = np.array([0.0, 1.0, 0.0], dtype=np.float32)

        xs = np.arange(minx, maxx + 1, dtype=np.float32) + 0.5
        ys = np.arange(miny, maxy + 1, dtype=np.float32) + 0.5
        gx, gy = np.meshgrid(xs, ys)
        w0 = ((y1 - y2) * (gx - x2) + (x2 - x1) * (gy - y2)) * inv_d
        w1 = ((y2 - y0) * (gx - x2) + (x0 - x2) * (gy - y2)) * inv_d
        w2 = 1.0 - w0 - w1

        inside = (w0 >= -0.015) & (w1 >= -0.015) & (w2 >= -0.015)
        if not np.any(inside):
            continue
        iy, ix = np.nonzero(inside)
        py_idx, px_idx = miny + iy, minx + ix
        bw0 = np.clip(w0[iy, ix], 0.0, 1.0)[:, None]
        bw1 = np.clip(w1[iy, ix], 0.0, 1.0)[:, None]
        bw2 = np.clip(w2[iy, ix], 0.0, 1.0)[:, None]
        bsum = np.maximum(bw0 + bw1 + bw2, 1e-6)
        bw0 /= bsum; bw1 /= bsum; bw2 /= bsum

        pos_buf[py_idx, px_idx] = bw0 * p0 + bw1 * p1 + bw2 * p2
        nn = bw0 * n0 + bw1 * n1 + bw2 * n2
        nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-6)
        nor_buf[py_idx, px_idx] = nn
        tan_buf[py_idx, px_idx] = T
        bit_buf[py_idx, px_idx] = B
        mask_buf[py_idx, px_idx] = True

    vy, vx = np.nonzero(mask_buf)
    P, N, T, B = pos_buf[vy, vx], nor_buf[vy, vx], tan_buf[vy, vx], bit_buf[vy, vx]
    T = T - np.sum(T * N, axis=1, keepdims=True) * N
    T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-6)
    B_orth = np.cross(N, T)
    B = B_orth * np.where(np.sum(B_orth * B, axis=1, keepdims=True) >= 0.0, 1.0, -1.0)

    base_col, F_tan, ao, rough, fur_str = anatomical_coat_and_flow(P, N)
    C_tan = np.cross(N, F_tan)
    C_tan /= np.maximum(np.linalg.norm(C_tan, axis=1, keepdims=True), 1e-6)

    def eval_fur_height(pts):
        along = np.sum(pts * F_tan, axis=1)
        across = np.sum(pts * C_tan, axis=1)
        depth = np.sum(pts * N, axis=1)
        n1 = hash3_noise(along * 46.0, across * 185.0, depth * 75.0)
        n2 = hash3_noise(along * 95.0 + 17.3, across * 390.0 - 9.1, depth * 130.0 + 3.7)
        n3 = hash3_noise(along * 175.0 - 31.2, across * 760.0 + 23.4, depth * 200.0 - 11.5)
        return n1 * 0.42 + n2 * 0.36 + n3 * 0.22

    h0 = eval_fur_height(P)
    eps = 0.0008
    ht = eval_fur_height(P + T * eps)
    hb = eval_fur_height(P + B * eps)

    # Rich, soft agouti strand variation (visible fine directional fur fibers!)
    strand_var = (h0 - 0.5) * 2.0
    tip_warm = np.array([1.07, 1.03, 0.96], dtype=np.float32)
    root_deep = np.array([0.88, 0.85, 0.83], dtype=np.float32)
    t_blend = np.clip(0.5 + strand_var * 0.5, 0.0, 1.0)[:, None]
    strand_tint = root_deep[None, :] * (1.0 - t_blend) + tip_warm[None, :] * t_blend

    albedo_lin = base_col * (1.0 + strand_var[:, None] * 0.16 * fur_str[:, None]) * (
        1.0 * (1.0 - fur_str[:, None]) + strand_tint * fur_str[:, None]
    )
    albedo_lin *= (0.88 + 0.12 * ao[:, None])
    albedo_srgb = linear_to_srgb(albedo_lin)

    # Crisp directional fur normal map
    normal_strength = 0.0028 * fur_str
    dx = (h0 - ht) / eps * normal_strength
    dy = (h0 - hb) / eps * normal_strength
    dz = np.ones_like(dx)
    nlen = np.sqrt(dx * dx + dy * dy + dz * dz)

    rough_final = np.clip(rough - strand_var * 0.05 * fur_str, 0.45, 0.96)
    ao_final = np.clip(ao * (0.90 + 0.10 * h0), 0.48, 1.0)

    alb_img = np.zeros((res, res, 4), dtype=np.float32)
    alb_img[:, :, :3] = linear_to_srgb(np.array([0.62, 0.48, 0.35], dtype=np.float32))
    alb_img[:, :, 3] = 1.0
    alb_img[vy, vx, :3] = albedo_srgb

    nrm_img = np.zeros((res, res, 4), dtype=np.float32)
    nrm_img[:, :, 0] = 0.5; nrm_img[:, :, 1] = 0.5; nrm_img[:, :, 2] = 1.0; nrm_img[:, :, 3] = 1.0
    nrm_img[vy, vx, 0] = (dx / nlen) * 0.5 + 0.5
    nrm_img[vy, vx, 1] = (dy / nlen) * 0.5 + 0.5
    nrm_img[vy, vx, 2] = (dz / nlen) * 0.5 + 0.5

    orm_img = np.zeros((res, res, 4), dtype=np.float32)
    orm_img[:, :, 0] = 1.0; orm_img[:, :, 1] = 0.90; orm_img[:, :, 2] = 0.0; orm_img[:, :, 3] = 1.0
    orm_img[vy, vx, 0] = ao_final
    orm_img[vy, vx, 1] = rough_final

    # Gutter padding (6 passes)
    cur_mask = mask_buf.copy()
    for _ in range(6):
        dilated = cur_mask.copy()
        for dy_s, dx_s in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            sm = np.roll(cur_mask, shift=(dy_s, dx_s), axis=(0, 1))
            fill = (~dilated) & sm
            if np.any(fill):
                alb_img[fill] = np.roll(alb_img, shift=(dy_s, dx_s), axis=(0, 1))[fill]
                nrm_img[fill] = np.roll(nrm_img, shift=(dy_s, dx_s), axis=(0, 1))[fill]
                orm_img[fill] = np.roll(orm_img, shift=(dy_s, dx_s), axis=(0, 1))[fill]
                dilated |= fill
        cur_mask = dilated

    def make_bl_img(name, arr, colorspace='sRGB'):
        img = bpy.data.images.new(name, width=res, height=res, alpha=True, float_buffer=False)
        img.colorspace_settings.name = colorspace
        img.pixels.foreach_set(arr.ravel())
        img.pack()
        return img

    img_alb = make_bl_img("Fur_Albedo", alb_img, 'sRGB')
    img_nrm = make_bl_img("Fur_Normal", nrm_img, 'Non-Color')
    img_orm = make_bl_img("Fur_ORM", orm_img, 'Non-Color')
    print(f"[Bake] Generated 1024x1024 PBR fur maps ({mask_buf.mean()*100:.1f}% UV coverage, {time.time()-t0:.2f}s)")
    return img_alb, img_nrm, img_orm


def create_fur_body_material(img_alb, img_nrm, img_orm):
    mat = bpy.data.materials.new("Fur_Cream")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.72
    if "Sheen Roughness" in bsdf.inputs:
        bsdf.inputs["Sheen Roughness"].default_value = 0.65
    if "Sheen Tint" in bsdf.inputs:
        bsdf.inputs["Sheen Tint"].default_value = (1.0, 0.95, 0.88, 1.0)
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.22

    tex_alb = nt.nodes.new("ShaderNodeTexImage")
    tex_alb.image = img_alb
    nt.links.new(tex_alb.outputs["Color"], bsdf.inputs["Base Color"])

    tex_nrm = nt.nodes.new("ShaderNodeTexImage")
    tex_nrm.image = img_nrm
    nrm_map = nt.nodes.new("ShaderNodeNormalMap")
    nrm_map.inputs["Strength"].default_value = 0.72
    nt.links.new(tex_nrm.outputs["Color"], nrm_map.inputs["Color"])
    nt.links.new(nrm_map.outputs["Normal"], bsdf.inputs["Normal"])

    tex_orm = nt.nodes.new("ShaderNodeTexImage")
    tex_orm.image = img_orm
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tex_orm.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    gltf_ng = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
    gltf_ng.interface.new_socket(name="Occlusion", in_out='INPUT', socket_type='NodeSocketFloat')
    ao_node = nt.nodes.new("ShaderNodeGroup")
    ao_node.node_tree = gltf_ng
    nt.links.new(sep.outputs["Red"], ao_node.inputs["Occlusion"])

    return mat


# ---------------------------------------------------------------------------
# 4. Expressive Dark Espresso-Brown Eyes with Glossy Cornea Reflections
# ---------------------------------------------------------------------------

def create_iris_texture(res=256):
    y, x = np.mgrid[0:res, 0:res].astype(np.float32)
    u = (x / (res - 1)) * 2.0 - 1.0
    v = (y / (res - 1)) * 2.0 - 1.0
    r = np.sqrt(u * u + v * v)
    ang = np.arctan2(v, u)

    fibers = (
        0.5 + 0.24 * np.sin(ang * 28.0 + r * 8.0) +
        0.16 * np.sin(ang * 55.0 - r * 14.0) +
        0.10 * np.cos(ang * 89.0 + r * 20.0)
    )
    pupil = 1.0 - np.clip((r - 0.44) / 0.07, 0.0, 1.0)
    limbal = np.clip((r - 0.74) / 0.14, 0.0, 1.0)
    warm_glow = np.exp(-(((u + 0.16) / 0.44) ** 2) - (((v + 0.26) / 0.40) ** 2)) * (1.0 - pupil) * (1.0 - limbal)

    col = np.zeros((res, res, 4), dtype=np.float32)
    # Deep soulful photographic dark-chocolate rabbit iris
    iris_r = 0.14 + fibers * 0.10 + warm_glow * 0.15
    iris_g = 0.068 + fibers * 0.048 + warm_glow * 0.08
    iris_b = 0.032 + fibers * 0.020 + warm_glow * 0.030

    iris_r = iris_r * (1.0 - limbal * 0.72) * (1.0 - pupil * 0.96) + 0.006 * pupil
    iris_g = iris_g * (1.0 - limbal * 0.74) * (1.0 - pupil * 0.96) + 0.006 * pupil
    iris_b = iris_b * (1.0 - limbal * 0.76) * (1.0 - pupil * 0.96) + 0.008 * pupil

    # Delicate soft round catchlight sparkle (complements real Three.js clearcoat reflections!)
    glint1 = np.exp(-(((u + 0.25) / 0.085) ** 2) - (((v - 0.27) / 0.090) ** 2)) * 0.58
    glint2 = np.exp(-(((u - 0.28) / 0.042) ** 2) - (((v + 0.22) / 0.042) ** 2)) * 0.22
    glint = np.clip(glint1 + glint2, 0.0, 0.65)

    col[:, :, 0] = np.clip(iris_r + glint, 0.0, 1.0)
    col[:, :, 1] = np.clip(iris_g + glint * 0.97, 0.0, 1.0)
    col[:, :, 2] = np.clip(iris_b + glint * 0.92, 0.0, 1.0)
    col[:, :, 3] = 1.0

    img = bpy.data.images.new("Eye_Iris_Tex", width=res, height=res, alpha=True, float_buffer=False)
    img.colorspace_settings.name = 'sRGB'
    img.pixels.foreach_set(col.ravel())
    img.pack()
    return img


def build_eyes():
    iris_img = create_iris_texture(256)
    mat_eye = bpy.data.materials.new("Eye_Iris")
    mat_eye.use_nodes = True
    nt = mat_eye.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = iris_img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.04
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 1.0
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.015
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = 1.50

    eye_objs = {}
    for side, pos, gaze_np in (("L", EYE_L_POS, EYE_GAZE_L), ("R", EYE_R_POS, EYE_GAZE_R)):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=EYE_RADIUS, location=tuple(pos))
        eye = bpy.context.active_object
        eye.name = f"Eye_{side}"
        eye.data.name = f"Eye_{side}_Mesh"
        gaze = Vector(gaze_np).normalized()
        eye.rotation_mode = 'QUATERNION'
        eye.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(gaze)
        eye.data.polygons.foreach_set("use_smooth", [True] * len(eye.data.polygons))

        uv_layer = eye.data.uv_layers.active.data
        for poly in eye.data.polygons:
            for li in poly.loop_indices:
                vco = eye.data.vertices[eye.data.loops[li].vertex_index].co
                scale = 1.0 / (EYE_RADIUS * 0.84)
                if vco.z > 0.0:
                    u = 0.5 + vco.x * scale * 0.5
                    v = 0.5 + vco.y * scale * 0.5
                else:
                    u, v = 0.02, 0.02
                uv_layer[li].uv = (max(0.01, min(0.99, u)), max(0.01, min(0.99, v)))

        eye.data.materials.append(mat_eye)
        eye_objs[side] = eye
    return eye_objs


# ---------------------------------------------------------------------------
# 5. Restrained, Seamlessly Color-Matched Silhouette Fur Tufts (True MASK!)
# ---------------------------------------------------------------------------

def create_fur_card_atlas(res=512):
    y, x = np.mgrid[0:res, 0:res].astype(np.float32)
    alb = np.zeros((res, res, 4), dtype=np.float32)
    half = res // 2
    rng = np.random.default_rng(77)

    for qy in range(2):
        for qx in range(2):
            u = (x[qy*half:(qy+1)*half, qx*half:(qx+1)*half] - qx * half) / (half - 1)
            v = (y[qy*half:(qy+1)*half, qx*half:(qx+1)*half] - qy * half) / (half - 1)
            alpha = np.zeros_like(u)
            shade = np.ones_like(u)

            # 32 delicate, ultra-fine wispy hair tips
            n_strands = 32
            for i in range(n_strands):
                root_x = 0.14 + 0.72 * (i / (n_strands - 1)) + rng.uniform(-0.02, 0.02)
                splay = (root_x - 0.5) * rng.uniform(0.35, 0.65)
                length = rng.uniform(0.62, 0.96) * (1.0 - 0.40 * abs(root_x - 0.5) * 2.0)
                curve = rng.uniform(-0.10, 0.10)
                w_root = rng.uniform(0.022, 0.036)
                br = rng.uniform(0.94, 1.06)

                t = np.clip(v / max(length, 1e-4), 0.0, 1.2)
                cx = root_x + splay * t + curve * (t * t)
                w = w_root * (1.0 - 0.88 * np.power(np.clip(t, 0.0, 1.0), 1.25))
                dist = np.abs(u - cx)
                sa = np.clip(1.0 - dist / np.maximum(w, 1e-4), 0.0, 1.0)
                sa *= (t <= 1.0).astype(np.float32) * np.clip(v * 5.0, 0.2, 1.0)
                sa = np.power(sa, 0.65)

                higher = sa > alpha
                tip_l = br * (0.94 + 0.10 * np.clip(t, 0.0, 1.0))
                shade = np.where(higher, tip_l, shade)
                alpha = np.maximum(alpha, sa)

            alb[qy*half:(qy+1)*half, qx*half:(qx+1)*half, 0] = np.clip(shade, 0.0, 1.0)
            alb[qy*half:(qy+1)*half, qx*half:(qx+1)*half, 1] = np.clip(shade * 0.99, 0.0, 1.0)
            alb[qy*half:(qy+1)*half, qx*half:(qx+1)*half, 2] = np.clip(shade * 0.97, 0.0, 1.0)
            alb[qy*half:(qy+1)*half, qx*half:(qx+1)*half, 3] = np.clip(alpha * 1.25, 0.0, 1.0)

    img_a = bpy.data.images.new("Fur_Tufts_Atlas", width=res, height=res, alpha=True, float_buffer=False)
    img_a.colorspace_settings.name = 'sRGB'
    img_a.pixels.foreach_set(alb.ravel())
    img_a.pack()
    return img_a


def build_fur_cards(body):
    """
    Restrained, ultra-soft wispy silhouette tufts placed strictly on fluffy
    edges (lower cheeks, fluffy chest bib, ear outer rims, and cotton tail)
    so the bunny gets a fuzzy outline with ZERO scaly patches on the back!
    Color-matched cleanly in linear color space (NO double-gamma darkening!).
    """
    img_a = create_fur_card_atlas(512)
    mat = bpy.data.materials.new("Fur_Tufts")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    bsdf.inputs["Roughness"].default_value = 0.90
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.78
    if "Sheen Roughness" in bsdf.inputs:
        bsdf.inputs["Sheen Roughness"].default_value = 0.62
    if "Sheen Tint" in bsdf.inputs:
        bsdf.inputs["Sheen Tint"].default_value = (1.0, 0.96, 0.90, 1.0)
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.15

    tex_a = nt.nodes.new("ShaderNodeTexImage")
    tex_a.image = img_a
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Col"
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs["Factor"].default_value = 1.0
    nt.links.new(tex_a.outputs["Color"], mix.inputs[6])
    nt.links.new(vcol.outputs["Color"], mix.inputs[7])
    nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])

    # Use Math > GREATER_THAN node so Blender 5.2 glTF exporter emits true alphaMode: MASK!
    thresh = nt.nodes.new("ShaderNodeMath")
    thresh.operation = 'GREATER_THAN'
    thresh.inputs[1].default_value = 0.34
    nt.links.new(tex_a.outputs["Alpha"], thresh.inputs[0])
    nt.links.new(thresh.outputs["Value"], bsdf.inputs["Alpha"])

    mesh = body.data
    n_v = len(mesh.vertices)
    v_pos = np.empty(n_v * 3, dtype=np.float32)
    v_nor = np.empty(n_v * 3, dtype=np.float32)
    mesh.vertices.foreach_get("co", v_pos)
    mesh.vertices.foreach_get("normal", v_nor)
    v_pos = v_pos.reshape((n_v, 3))
    v_nor = v_nor.reshape((n_v, 3))

    base_col, F_tan, ao, _, fur_str = anatomical_coat_and_flow(v_pos, v_nor)

    d_eye = np.minimum(np.linalg.norm(v_pos - EYE_L_POS, axis=1), np.linalg.norm(v_pos - EYE_R_POS, axis=1))
    d_nose = np.linalg.norm(v_pos - NOSE_POS, axis=1)
    x, y, z = v_pos[:, 0], v_pos[:, 1], v_pos[:, 2]
    ax = np.abs(x)

    # Restrained silhouette-fluff placement ONLY (fluffy lower cheeks, ivory chest ruff, cotton tail!)
    in_cheek = (ax > 0.058) & (y > 0.080) & (y < 0.165) & (z > 0.238) & (z < 0.295)
    in_chest = (ax < 0.075) & (y > 0.115) & (z > 0.115) & (z < 0.215)
    in_tail = (y < -0.195) & (z > 0.075)

    valid = (d_eye > 0.048) & (d_nose > 0.038) & (z > 0.038) & (fur_str > 0.78) & (in_cheek | in_chest | in_tail)
    cand_idx = np.nonzero(valid)[0]

    rng = np.random.default_rng(2026)
    rng.shuffle(cand_idx)
    selected = []
    sel_pts = []
    for idx in cand_idx:
        p = v_pos[idx]
        min_r2 = (0.019 ** 2) if (in_tail[idx] or in_cheek[idx]) else (0.024 ** 2)
        ok = True
        for sp in sel_pts:
            d = p - sp
            if float(d[0]*d[0] + d[1]*d[1] + d[2]*d[2]) < min_r2:
                ok = False
                break
        if ok:
            selected.append(idx)
            sel_pts.append(p)
            if len(selected) >= 95:
                break

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    col_layer = bm.loops.layers.color.new("Col")

    for ci, idx in enumerate(selected):
        p = Vector(v_pos[idx])
        n = Vector(v_nor[idx]).normalized()
        f = Vector(F_tan[idx]).normalized()
        side = n.cross(f).normalized()

        if in_cheek[idx]:
            cw, cl, lift = 0.018, 0.020, 0.18
        elif in_tail[idx]:
            cw, cl, lift = 0.024, 0.024, 0.24
        else:  # chest ruff
            cw, cl, lift = 0.020, 0.022, 0.18

        root = p - n * 0.005
        mid_dir = (f * (1.0 - lift) + n * lift).normalized()
        tip_dir = (f * (1.0 - lift * 0.40) + n * (lift * 0.40)).normalized()
        p_mid = root + mid_dir * (cl * 0.52)
        p_tip = p_mid + tip_dir * (cl * 0.50)

        v00 = bm.verts.new(root - side * (cw * 0.5))
        v01 = bm.verts.new(root + side * (cw * 0.5))
        v10 = bm.verts.new(p_mid - side * (cw * 0.46) - n * 0.0015)
        v11 = bm.verts.new(p_mid + side * (cw * 0.46) - n * 0.0015)
        v20 = bm.verts.new(p_tip - side * (cw * 0.36) - n * 0.003)
        v21 = bm.verts.new(p_tip + side * (cw * 0.36) - n * 0.003)

        qx, qy = ci % 2, (ci // 2) % 2
        u0, u1 = qx * 0.5 + 0.02, (qx + 1) * 0.5 - 0.02
        v0, vm, v1 = qy * 0.5 + 0.02, qy * 0.5 + 0.25, (qy + 1) * 0.5 - 0.02

        # Bright soft ivory/cream matched cleanly to body fur (no dark spikes!)
        bc = np.clip(base_col[idx] * 1.18, 0.0, 1.0)
        if in_tail[idx]:
            bc = np.clip(np.array([0.84, 0.77, 0.68], dtype=np.float32), 0.0, 1.0)
        c_root = (float(bc[0]), float(bc[1]), float(bc[2]), 1.0)
        c_tip  = (min(1.0, float(bc[0] * 1.08)), min(1.0, float(bc[1] * 1.07)), min(1.0, float(bc[2] * 1.05)), 1.0)

        f1 = bm.faces.new((v00, v01, v11, v10))
        f2 = bm.faces.new((v10, v11, v21, v20))
        for face, uvs, cols in (
            (f1, [(u0, v0), (u1, v0), (u1, vm), (u0, vm)], [c_root, c_root, c_tip, c_tip]),
            (f2, [(u0, vm), (u1, vm), (u1, v1), (u0, v1)], [c_tip, c_tip, c_tip, c_tip]),
        ):
            face.smooth = True
            for loop, uv, cl_v in zip(face.loops, uvs, cols):
                loop[uv_layer].uv = uv
                loop[col_layer] = cl_v

    t_mesh = bpy.data.meshes.new("Fur_Tufts_Mesh")
    bm.to_mesh(t_mesh)
    bm.free()
    t_mesh.materials.append(mat)
    t_obj = bpy.data.objects.new("Fur_Tufts", t_mesh)
    bpy.context.collection.objects.link(t_obj)
    print(f"[FurCards] Built {len(selected)} restrained silhouette fur tufts ({len(t_mesh.polygons)*2} tris)")
    return t_obj


# ---------------------------------------------------------------------------
# 6. Delicate, Fine Tapered Rabbit Whiskers
# ---------------------------------------------------------------------------

def build_whiskers():
    mat = bpy.data.materials.new("Whiskers")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.88, 0.82, 0.74, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.45

    bm = bmesh.new()

    def add_whisker(p0, p1, p2, r0=0.00072, r1=0.00014, segs=5):
        rings = []
        for i in range(segs + 1):
            t = i / segs
            pt = ((1 - t) ** 2) * p0 + 2 * (1 - t) * t * p1 + (t ** 2) * p2
            tang = (2 * (1 - t) * (p1 - p0) + 2 * t * (p2 - p1)).normalized()
            up = Vector((0, 0, 1)) if abs(tang.z) < 0.9 else Vector((1, 0, 0))
            u = tang.cross(up).normalized()
            v = tang.cross(u).normalized()
            r = r0 * (1.0 - t) + r1 * t
            ring = [bm.verts.new(pt + (u * math.cos(k * math.tau / 3.0) + v * math.sin(k * math.tau / 3.0)) * r) for k in range(3)]
            rings.append(ring)
        for i in range(segs):
            for k in range(3):
                kn = (k + 1) % 3
                f = bm.faces.new((rings[i][k], rings[i][kn], rings[i+1][kn], rings[i+1][k]))
                f.smooth = True

    # Graceful, naturally proportioned rabbit whiskers framing the plump cheeks
    cheek_specs = [
        (0.022, 0.188, 0.276,  0.092, 0.192, 0.285,  0.152, 0.172, 0.276),
        (0.024, 0.186, 0.271,  0.098, 0.185, 0.272,  0.162, 0.158, 0.256),
        (0.024, 0.183, 0.266,  0.092, 0.176, 0.259,  0.150, 0.146, 0.240),
        (0.020, 0.189, 0.269,  0.082, 0.188, 0.268,  0.132, 0.166, 0.250),
        (0.022, 0.180, 0.263,  0.080, 0.170, 0.251,  0.128, 0.144, 0.232),
    ]
    brow_specs = [
        (0.058, 0.152, 0.336,  0.086, 0.164, 0.358,  0.108, 0.158, 0.372),
    ]
    for sx in (-1.0, 1.0):
        for (x0, y0, z0, x1, y1, z1, x2, y2, z2) in cheek_specs:
            add_whisker(Vector((sx*x0, y0, z0)), Vector((sx*x1, y1, z1)), Vector((sx*x2, y2, z2)), r0=0.00095, r1=0.00022)
        for (x0, y0, z0, x1, y1, z1, x2, y2, z2) in brow_specs:
            add_whisker(Vector((sx*x0, y0, z0)), Vector((sx*x1, y1, z1)), Vector((sx*x2, y2, z2)), r0=0.00072, r1=0.00018, segs=4)

    w_mesh = bpy.data.meshes.new("Whiskers_Mesh")
    bm.to_mesh(w_mesh)
    bm.free()
    w_mesh.materials.append(mat)
    w_obj = bpy.data.objects.new("Whiskers", w_mesh)
    bpy.context.collection.objects.link(w_obj)
    print(f"[Whiskers] Built 12 delicate tapered whiskers ({len(w_mesh.polygons)*2} tris)")
    return w_obj


# ---------------------------------------------------------------------------
# 7. Facial Morph Targets (Shape Keys): Smooth Eyelids, Nose, Chewing, Cheeks
# ---------------------------------------------------------------------------

def add_morph_targets(body):
    mesh = body.data
    n = len(mesh.vertices)
    base_co = np.empty(n * 3, dtype=np.float32)
    mesh.vertices.foreach_get("co", base_co)
    v0 = base_co.reshape((n, 3))

    body.shape_key_add(name="Basis", from_mix=False)

    def vg_weights(name):
        w = np.zeros(n, dtype=np.float32)
        vg = body.vertex_groups.get(name)
        if not vg:
            return w
        gidx = vg.index
        for vi, vert in enumerate(mesh.vertices):
            for g in vert.groups:
                if g.group == gidx:
                    w[vi] = g.weight
                    break
        return w

    def deform_eyelids(target_v, side, eye_p, gaze_np, upper_drop, lower_lift):
        out_dir = gaze_np.copy()
        up_dir = np.array([0.0, 0.0, 1.0], dtype=np.float32)
        right_dir = np.cross(out_dir, up_dir)
        right_dir /= np.linalg.norm(right_dir)
        up_dir = np.cross(right_dir, out_dir)

        for part, delta_el in (("Upper", -upper_drop), ("Lower", lower_lift)):
            w = vg_weights(f"__LID_{side}_{part}")
            idx = np.nonzero(w > 0.01)[0]
            if len(idx) == 0:
                continue
            rel = v0[idx] - eye_p
            rad = np.linalg.norm(rel, axis=1)
            c_out = np.sum(rel * out_dir, axis=1)
            c_rgt = np.sum(rel * right_dir, axis=1)
            c_up  = np.sum(rel * up_dir, axis=1)
            el = np.arcsin(np.clip(c_up / np.maximum(rad, 1e-5), -0.999, 0.999))
            az = np.arctan2(c_rgt, c_out)
            new_el = el + delta_el * np.power(w[idx], 0.85)
            new_r = np.maximum(rad, EYE_RADIUS + 0.0017)
            local = (
                out_dir[None, :] * (np.cos(new_el) * np.cos(az) * new_r)[:, None] +
                right_dir[None, :] * (np.cos(new_el) * np.sin(az) * new_r)[:, None] +
                up_dir[None, :] * (np.sin(new_el) * new_r)[:, None]
            )
            target_v[idx] = eye_p + local

    # Full smooth blink (upper sweeps smoothly down ~1.12 rad, lower rises ~0.72 rad to meet cleanly!)
    for side, eye_p, gaze_np in (("L", EYE_L_POS, EYE_GAZE_L), ("R", EYE_R_POS, EYE_GAZE_R)):
        sk = body.shape_key_add(name=f"Blink_{side}", from_mix=False)
        sk.value = 0.0
        tv = v0.copy()
        deform_eyelids(tv, side, eye_p, gaze_np, upper_drop=1.15, lower_lift=0.72)
        sk.data.foreach_set("co", tv.ravel())

    # Gentle contented half-closed almond eyes + cute soft cheek smile
    sk_sq = body.shape_key_add(name="Squint_Happy", from_mix=False)
    sk_sq.value = 0.0
    tv = v0.copy()
    deform_eyelids(tv, "L", EYE_L_POS, EYE_GAZE_L, upper_drop=0.76, lower_lift=0.66)
    deform_eyelids(tv, "R", EYE_R_POS, EYE_GAZE_R, upper_drop=0.76, lower_lift=0.66)
    chk = np.exp(-(((np.abs(v0[:, 0]) - 0.056) / 0.042) ** 2) - (((v0[:, 1] - 0.145) / 0.045) ** 2) - (((v0[:, 2] - 0.272) / 0.036) ** 2))
    tv[:, 2] += chk * 0.0055
    tv[:, 0] += np.sign(v0[:, 0]) * chk * 0.0035
    sk_sq.data.foreach_set("co", tv.ravel())

    # Rabbit Y-nose twitch
    sk_nt = body.shape_key_add(name="Nose_Twitch", from_mix=False)
    sk_nt.value = 0.0
    tv = v0.copy()
    dn = np.linalg.norm((v0 - NOSE_POS) * np.array([1.1, 1.0, 1.2]), axis=1)
    nw = np.exp(-((dn / 0.030) ** 2))
    tv[:, 2] += nw * 0.0058
    tv[:, 1] += nw * 0.0030
    sk_nt.data.foreach_set("co", tv.ravel())

    # Mouth nibble chew
    sk_ch = body.shape_key_add(name="Mouth_Chew", from_mix=False)
    sk_ch.value = 0.0
    tv = v0.copy()
    chin_p = np.array([0.0, 0.182, 0.256], dtype=np.float32)
    dc = np.linalg.norm((v0 - chin_p) * np.array([0.9, 1.0, 1.2]), axis=1)
    cw = np.exp(-((dc / 0.032) ** 2))
    tv[:, 2] -= cw * 0.0078
    tv[:, 1] -= cw * 0.0035
    tv[:, 0] += np.sign(v0[:, 0]) * cw * 0.0030
    sk_ch.data.foreach_set("co", tv.ravel())

    # Contented fluffy cheek puff
    sk_cp = body.shape_key_add(name="Cheek_Puff", from_mix=False)
    sk_cp.value = 0.0
    tv = v0.copy()
    pw = np.exp(-(((np.abs(v0[:, 0]) - 0.058) / 0.046) ** 2) - (((v0[:, 1] - 0.128) / 0.052) ** 2) - (((v0[:, 2] - 0.268) / 0.040) ** 2))
    tv[:, 0] += np.sign(v0[:, 0]) * pw * 0.0068
    tv[:, 2] -= pw * 0.0020
    sk_cp.data.foreach_set("co", tv.ravel())
    body.active_shape_key_index = 0

    for name in list(body.vertex_groups.keys()):
        if name.startswith("__LID_"):
            body.vertex_groups.remove(body.vertex_groups[name])

    print("[Morphs] Created 6 smooth facial morph targets")


# ---------------------------------------------------------------------------
# 8. 19-Joint Compatible Armature + Smooth Skinning + 10 Animations
# ---------------------------------------------------------------------------

BONE_SPECS = [
    ("Root",         None,           ( 0.000, -0.015, 0.038), ( 0.000, -0.015, 0.092)),
    ("Spine",        "Root",         ( 0.000, -0.048, 0.100), ( 0.000,  0.015, 0.165)),
    ("Chest",        "Spine",        ( 0.000,  0.015, 0.165), ( 0.000,  0.064, 0.226)),
    ("Neck",         "Chest",        ( 0.000,  0.064, 0.226), ( 0.000,  0.092, 0.272)),
    ("Head",         "Neck",         ( 0.000,  0.092, 0.272), ( 0.000,  0.112, 0.368)),
    ("Jaw",          "Head",         ( 0.000,  0.145, 0.268), ( 0.000,  0.198, 0.258)),
    ("Ear_L",        "Head",         (-0.044,  0.056, 0.378), (-0.068,  0.030, 0.478)),
    ("Ear_Tip_L",    "Ear_L",        (-0.068,  0.030, 0.478), (-0.092,  0.002, 0.575)),
    ("Ear_R",        "Head",         ( 0.044,  0.056, 0.378), ( 0.068,  0.030, 0.478)),
    ("Ear_Tip_R",    "Ear_R",        ( 0.068,  0.030, 0.478), ( 0.092,  0.002, 0.575)),
    ("Leg_FL_Upper", "Chest",        (-0.054,  0.086, 0.122), (-0.046,  0.110, 0.055)),
    ("Leg_FL",       "Leg_FL_Upper", (-0.046,  0.110, 0.055), (-0.042,  0.148, 0.016)),
    ("Leg_FR_Upper", "Chest",        ( 0.054,  0.086, 0.122), ( 0.046,  0.110, 0.055)),
    ("Leg_FR",       "Leg_FR_Upper", ( 0.046,  0.110, 0.055), ( 0.042,  0.148, 0.016)),
    ("Leg_BL_Upper", "Spine",        (-0.082, -0.090, 0.100), (-0.078, -0.045, 0.048)),
    ("Leg_BL",       "Leg_BL_Upper", (-0.078, -0.045, 0.048), (-0.074,  0.025, 0.016)),
    ("Leg_BR_Upper", "Spine",        ( 0.082, -0.090, 0.100), ( 0.078, -0.045, 0.048)),
    ("Leg_BR",       "Leg_BR_Upper", ( 0.078, -0.045, 0.048), ( 0.074,  0.025, 0.016)),
    ("Tail",         "Spine",        ( 0.000, -0.175, 0.096), ( 0.000, -0.230, 0.132)),
]


def build_armature():
    arm_data = bpy.data.armatures.new("BunnyArmature")
    arm_obj = bpy.data.objects.new("BunnyArmature", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    arm_obj.select_set(True)

    bpy.ops.object.mode_set(mode='EDIT')
    ebones = {}
    for name, parent, head, tail in BONE_SPECS:
        eb = arm_data.edit_bones.new(name)
        eb.head = Vector(head)
        eb.tail = Vector(tail)
        if parent:
            eb.parent = ebones[parent]
        ebones[name] = eb
    bpy.ops.object.mode_set(mode='OBJECT')
    return arm_obj


def compute_smooth_skin_weights(obj, arm_obj, head_only=False):
    mesh = obj.data
    n = len(mesh.vertices)
    coords = np.empty(n * 3, dtype=np.float32)
    mesh.vertices.foreach_get("co", coords)
    P = coords.reshape((n, 3))

    for name, *_ in BONE_SPECS:
        if name not in obj.vertex_groups:
            obj.vertex_groups.new(name=name)

    if head_only:
        obj.vertex_groups["Head"].add(list(range(n)), 1.0, 'REPLACE')
        return

    bone_names = [b[0] for b in BONE_SPECS if b[0] != "Root"]
    weights = np.zeros((n, len(bone_names)), dtype=np.float32)
    x, y, z = P[:, 0], P[:, 1], P[:, 2]

    radii = {
        "Spine": 0.125, "Chest": 0.115, "Neck": 0.085, "Head": 0.115,
        "Jaw": 0.038,
        "Ear_L": 0.045, "Ear_Tip_L": 0.048, "Ear_R": 0.045, "Ear_Tip_R": 0.048,
        "Leg_FL_Upper": 0.048, "Leg_FL": 0.044, "Leg_FR_Upper": 0.048, "Leg_FR": 0.044,
        "Leg_BL_Upper": 0.066, "Leg_BL": 0.050, "Leg_BR_Upper": 0.066, "Leg_BR": 0.050,
        "Tail": 0.058,
    }
    spec_map = {b[0]: (np.array(b[2], dtype=np.float32), np.array(b[3], dtype=np.float32)) for b in BONE_SPECS}

    for bi, bname in enumerate(bone_names):
        a, b = spec_map[bname]
        ab = b - a
        t = np.clip(np.sum((P - a) * ab, axis=1) / max(float(np.dot(ab, ab)), 1e-6), 0.0, 1.0)
        dist = np.linalg.norm(P - (a + t[:, None] * ab), axis=1)
        w = np.exp(-((dist / radii[bname]) ** 2.4))

        if bname in ("Ear_L", "Ear_Tip_L"):
            w *= (z > 0.358) & (x < 0.0)
            w *= np.clip((z - (0.364 if bname == "Ear_L" else 0.455)) / 0.030, 0.0, 1.0)
        elif bname in ("Ear_R", "Ear_Tip_R"):
            w *= (z > 0.358) & (x > 0.0)
            w *= np.clip((z - (0.364 if bname == "Ear_R" else 0.455)) / 0.030, 0.0, 1.0)
        elif bname == "Head":
            w *= np.clip((0.395 - z) / 0.028, 0.0, 1.0) * np.clip((z - 0.210) / 0.045, 0.0, 1.0)
            d_eye = np.minimum(np.linalg.norm(P - EYE_L_POS, axis=1), np.linalg.norm(P - EYE_R_POS, axis=1))
            w = np.where(d_eye < 0.042, 6.0, w)
        elif bname == "Jaw":
            w *= ((z < 0.270) & (z > 0.222) & (y > 0.145) & (np.abs(x) < 0.042)) * 0.85
        elif bname in ("Leg_FL_Upper", "Leg_FL"):
            w *= (x < 0.01) & (y > 0.055) & (z < 0.155)
        elif bname in ("Leg_FR_Upper", "Leg_FR"):
            w *= (x > -0.01) & (y > 0.055) & (z < 0.155)
        elif bname in ("Leg_BL_Upper", "Leg_BL"):
            w *= (x < 0.0) & (y < 0.055) & (z < 0.145)
        elif bname in ("Leg_BR_Upper", "Leg_BR"):
            w *= (x > 0.0) & (y < 0.055) & (z < 0.145)
        elif bname == "Tail":
            w *= (y < -0.152)
        elif bname == "Neck":
            w *= (z > 0.175) & (z < 0.310)
        elif bname == "Chest":
            w *= (z < 0.265) & (y > -0.04)
        elif bname == "Spine":
            w *= (z < 0.250) & (y < 0.08)

        weights[:, bi] = w

    for vi in range(n):
        row = weights[vi]
        top_idx = np.argsort(row)[-4:]
        top_vals = row[top_idx]
        s = float(top_vals.sum())
        if s < 1e-6:
            obj.vertex_groups["Spine"].add([vi], 1.0, 'REPLACE')
        else:
            for bi, val in zip(top_idx, top_vals):
                if val / s > 0.01:
                    obj.vertex_groups[bone_names[bi]].add([vi], float(val / s), 'REPLACE')


def transfer_skin_weights_from_body(target_obj, body_obj):
    b_mesh = body_obj.data
    kd = KDTree(len(b_mesh.vertices))
    for i, v in enumerate(b_mesh.vertices):
        kd.insert(v.co, i)
    kd.balance()

    for vg in body_obj.vertex_groups:
        if vg.name not in target_obj.vertex_groups:
            target_obj.vertex_groups.new(name=vg.name)

    for ti, tv in enumerate(target_obj.data.vertices):
        _, bi, _ = kd.find(tv.co)
        for g in b_mesh.vertices[bi].groups:
            gname = body_obj.vertex_groups[g.group].name
            target_obj.vertex_groups[gname].add([ti], g.weight, 'REPLACE')


def bind_to_armature(arm_obj, body, fur_cards, whiskers, eye_objs):
    for obj in (body, fur_cards, whiskers):
        obj.parent = arm_obj
        mod = obj.modifiers.new("Armature", 'ARMATURE')
        mod.object = arm_obj

    bpy.context.view_layer.update()
    for side, eye in eye_objs.items():
        mat_world = eye.matrix_world.copy()
        eye.parent = arm_obj
        eye.parent_type = 'BONE'
        eye.parent_bone = "Head"
        bpy.context.view_layer.update()
        # Use Blender's exact parent inverse relative to bone tail so world transform is 100% preserved!
        pbone = arm_obj.pose.bones["Head"]
        bone_tail_world = arm_obj.matrix_world @ Matrix.Translation(pbone.tail) @ pbone.matrix.to_3x3().to_4x4()
        eye.matrix_parent_inverse = bone_tail_world.inverted()
        eye.matrix_world = mat_world
        bpy.context.view_layer.update()
        print(f"[Eye] {eye.name} world pos = {tuple(round(c, 4) for c in eye.matrix_world.translation)}")


def bake_animations(arm_obj):
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='POSE')
    arm_obj.animation_data_create()
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = 'XYZ'

    def reset_pose():
        for pb in arm_obj.pose.bones:
            pb.location = (0, 0, 0)
            pb.rotation_euler = (0, 0, 0)
            pb.scale = (1, 1, 1)

    def make_clip(name, frames, pose_fn):
        act = bpy.data.actions.new(name)
        arm_obj.animation_data.action = act
        for f in range(1, frames + 1):
            t = (f - 1) / float(frames)
            reset_pose()
            pose_fn(t, f, frames)
            for pb in arm_obj.pose.bones:
                pb.keyframe_insert(data_path="location", frame=f)
                pb.keyframe_insert(data_path="rotation_euler", frame=f)
                pb.keyframe_insert(data_path="scale", frame=f)
        track = arm_obj.animation_data.nla_tracks.new()
        track.name = name
        track.strips.new(name, 1, act)
        track.mute = (name != "Idle")  # prevent 10 tracks stacking on rest pose frame 1!
        arm_obj.animation_data.action = None

    pb = arm_obj.pose.bones

    def anim_idle(t, f, n):
        b = math.sin(t * math.tau * 2.0)
        sway = math.sin(t * math.tau)
        pb["Chest"].scale = (1.0 + b * 0.018, 1.0 + b * 0.014, 1.0 + b * 0.012)
        pb["Chest"].rotation_euler = (b * 0.018, 0.0, sway * 0.010)
        pb["Spine"].scale = (1.0 + b * 0.012, 1.0, 1.0 + b * 0.008)
        pb["Head"].rotation_euler = (-b * 0.016, sway * 0.018, sway * 0.014)
        pb["Ear_L"].rotation_euler = (b * 0.022 + sway * 0.018, 0.0, sway * 0.012)
        pb["Ear_R"].rotation_euler = (b * 0.022 - sway * 0.018, 0.0, -sway * 0.012)

    def anim_walk(t, f, n):
        p = (t * 2.0) % 1.0
        air = max(0.0, math.sin(p * math.pi))
        pb["Root"].location = (0.0, 0.0, (air ** 1.3) * 0.044)
        pitch = math.sin(p * math.tau) * 0.14
        pb["Spine"].rotation_euler = (pitch * 0.75, 0.0, 0.0)
        pb["Chest"].rotation_euler = (-pitch * 0.45, 0.0, 0.0)
        pb["Head"].rotation_euler = (-pitch * 0.25, 0.0, 0.0)
        fl = math.sin(p * math.tau - 0.5) * 0.36
        bl = -math.sin(p * math.tau + 0.3) * 0.46
        pb["Leg_FL_Upper"].rotation_euler = (fl, 0.0, 0.0)
        pb["Leg_FR_Upper"].rotation_euler = (fl * 0.96, 0.0, 0.0)
        pb["Leg_BL_Upper"].rotation_euler = (bl, 0.0, 0.0)
        pb["Leg_BR_Upper"].rotation_euler = (bl * 0.96, 0.0, 0.0)
        eb = math.sin(p * math.tau - 1.1) * 0.12
        pb["Ear_L"].rotation_euler = (-0.08 + eb, 0.0, 0.03)
        pb["Ear_R"].rotation_euler = (-0.08 + eb, 0.0, -0.03)

    def anim_run(t, f, n):
        air = max(0.0, math.sin(t * math.pi))
        pb["Root"].location = (0.0, 0.0, (air ** 1.15) * 0.088)
        pitch = math.sin(t * math.tau) * 0.25
        pb["Spine"].rotation_euler = (pitch, 0.0, 0.0)
        pb["Chest"].rotation_euler = (-pitch * 0.50, 0.0, 0.0)
        pb["Head"].rotation_euler = (-pitch * 0.30, 0.0, 0.0)
        fl = math.sin(t * math.tau - 0.4) * 0.58
        bl = -math.sin(t * math.tau + 0.4) * 0.70
        pb["Leg_FL_Upper"].rotation_euler = (fl, 0.0, 0.0)
        pb["Leg_FR_Upper"].rotation_euler = (fl, 0.0, 0.0)
        pb["Leg_BL_Upper"].rotation_euler = (bl, 0.0, 0.0)
        pb["Leg_BR_Upper"].rotation_euler = (bl, 0.0, 0.0)
        eb = math.sin(t * math.tau - 1.0) * 0.20
        pb["Ear_L"].rotation_euler = (-0.22 + eb, 0.0, 0.05)
        pb["Ear_R"].rotation_euler = (-0.22 + eb, 0.0, -0.05)

    def anim_sit(t, f, n):
        e = math.sin(min(1.0, t * 1.4) * math.pi * 0.5)
        pb["Root"].location = (0.0, 0.0, -0.012 * e)
        pb["Spine"].rotation_euler = (-0.06 * e, 0.0, 0.0)
        pb["Chest"].rotation_euler = (0.08 * e, 0.0, 0.0)
        pb["Leg_FL_Upper"].rotation_euler = (0.22 * e, 0.0, 0.0)
        pb["Leg_FR_Upper"].rotation_euler = (0.22 * e, 0.0, 0.0)
        pb["Ear_L"].rotation_euler = (-0.16 * e, 0.0, 0.05 * e)
        pb["Ear_R"].rotation_euler = (-0.16 * e, 0.0, -0.05 * e)

    def anim_wave(t, f, n):
        env = math.sin(t * math.pi)
        wiggle = math.sin(t * math.tau * 3.5) * env
        pb["Spine"].rotation_euler = (-0.24 * env, 0.0, 0.0)
        pb["Chest"].rotation_euler = (-0.14 * env, 0.0, 0.0)
        pb["Head"].rotation_euler = (0.20 * env, wiggle * 0.06, wiggle * 0.08)
        pb["Leg_FL_Upper"].rotation_euler = (-1.05 * env + wiggle * 0.24, 0.0, 0.16 * env)
        pb["Leg_FR_Upper"].rotation_euler = (-1.05 * env - wiggle * 0.24, 0.0, -0.16 * env)
        pb["Leg_FL"].rotation_euler = (-0.40 * env, 0.0, 0.0)
        pb["Leg_FR"].rotation_euler = (-0.40 * env, 0.0, 0.0)
        pb["Ear_L"].rotation_euler = (0.08 * env, 0.0, wiggle * 0.07)
        pb["Ear_R"].rotation_euler = (0.08 * env, 0.0, -wiggle * 0.07)

    def anim_yes(t, f, n):
        env = math.sin(t * math.pi)
        nod = math.sin(t * math.tau * 2.0) * env
        pb["Chest"].rotation_euler = (nod * 0.07, 0.0, 0.0)
        pb["Head"].rotation_euler = (nod * 0.24, 0.0, 0.0)
        pb["Ear_L"].rotation_euler = (0.12 * env - nod * 0.16, 0.0, 0.0)
        pb["Ear_R"].rotation_euler = (0.12 * env - nod * 0.16, 0.0, 0.0)

    def anim_no(t, f, n):
        env = math.sin(t * math.pi)
        shake = math.sin(t * math.tau * 2.5) * env
        pb["Head"].rotation_euler = (0.05 * env, shake * 0.30, shake * 0.07)
        pb["Ear_L"].rotation_euler = (-0.24 * env, 0.0, shake * 0.16)
        pb["Ear_R"].rotation_euler = (-0.24 * env, 0.0, shake * 0.16)

    def anim_jump(t, f, n):
        if t < 0.2:
            c = math.sin((t / 0.2) * math.pi)
            pb["Root"].location = (0.0, 0.0, -0.018 * c)
            pb["Spine"].rotation_euler = (0.12 * c, 0.0, 0.0)
        elif t < 0.85:
            u = (t - 0.2) / 0.65
            arc = math.sin(u * math.pi)
            kick = math.sin(u * math.tau)
            pb["Root"].location = (0.0, 0.0, arc * 0.19)
            pb["Spine"].rotation_euler = (-0.20 * arc, kick * 0.22, kick * 0.14)
            pb["Head"].rotation_euler = (-0.10 * arc, -kick * 0.20, kick * 0.16)
            pb["Leg_FL_Upper"].rotation_euler = (-0.48 * arc, 0.0, 0.10 * arc)
            pb["Leg_FR_Upper"].rotation_euler = (-0.48 * arc, 0.0, -0.10 * arc)
            pb["Leg_BL_Upper"].rotation_euler = (0.72 * arc, 0.0, 0.14 * arc)
            pb["Leg_BR_Upper"].rotation_euler = (0.72 * arc, 0.0, -0.14 * arc)
            pb["Ear_L"].rotation_euler = (-0.26 * arc, 0.0, 0.18 * arc)
            pb["Ear_R"].rotation_euler = (-0.26 * arc, 0.0, -0.18 * arc)
        else:
            u = (t - 0.85) / 0.15
            c = math.sin(u * math.pi)
            pb["Root"].location = (0.0, 0.0, -0.015 * c)

    def anim_sniff(t, f, n):
        env = math.sin(t * math.pi)
        bob = math.sin(t * math.tau * 3.0) * env
        pb["Chest"].rotation_euler = (0.14 * env, 0.0, 0.0)
        pb["Neck"].rotation_euler = (0.12 * env, 0.0, 0.0)
        pb["Head"].rotation_euler = (0.16 * env + bob * 0.06, math.sin(t * math.tau) * 0.12 * env, 0.0)
        pb["Ear_L"].rotation_euler = (0.24 * env, 0.0, -0.05 * env)
        pb["Ear_R"].rotation_euler = (0.24 * env, 0.0, 0.05 * env)

    def anim_loaf(t, f, n):
        b = math.sin(t * math.tau)
        pb["Root"].location = (0.0, 0.0, -0.018)
        pb["Spine"].scale = (1.03 + b * 0.015, 1.0, 0.96 + b * 0.012)
        pb["Chest"].scale = (1.02 + b * 0.018, 1.01 + b * 0.014, 0.97 + b * 0.012)
        pb["Head"].rotation_euler = (0.07 - b * 0.014, 0.0, 0.02)
        pb["Leg_FL_Upper"].rotation_euler = (0.36, 0.0, 0.0)
        pb["Leg_FR_Upper"].rotation_euler = (0.36, 0.0, 0.0)
        pb["Ear_L"].rotation_euler = (-0.24 + b * 0.02, 0.0, 0.08)
        pb["Ear_R"].rotation_euler = (-0.24 + b * 0.02, 0.0, -0.08)

    make_clip("Idle",  72, anim_idle)
    make_clip("Walk",  24, anim_walk)
    make_clip("Run",   12, anim_run)
    make_clip("Sit",   24, anim_sit)
    make_clip("Wave",  32, anim_wave)
    make_clip("Yes",   32, anim_yes)
    make_clip("No",    24, anim_no)
    make_clip("Jump",  19, anim_jump)
    make_clip("Sniff", 36, anim_sniff)
    make_clip("Loaf",  72, anim_loaf)

    reset_pose()
    bpy.ops.object.mode_set(mode='OBJECT')
    print("[Anims] Baked 10 rich skeletal clips")


def main():
    t_start = time.time()
    clear_scene()

    body = build_base_body_mesh()
    body = create_eyelid_meshes_and_join(body)

    unwrap_mesh(body)
    img_alb, img_nrm, img_orm = bake_fur_pbr_maps(body, res=1024)
    body.data.materials.append(create_fur_body_material(img_alb, img_nrm, img_orm))

    add_morph_targets(body)
    eye_objs = build_eyes()
    fur_cards = build_fur_cards(body)
    whiskers = build_whiskers()

    arm_obj = build_armature()
    compute_smooth_skin_weights(body, arm_obj)
    transfer_skin_weights_from_body(fur_cards, body)
    compute_smooth_skin_weights(whiskers, arm_obj, head_only=True)
    bind_to_armature(arm_obj, body, fur_cards, whiskers, eye_objs)
    bake_animations(arm_obj)

    os.makedirs(os.path.dirname(OUT_BLEND), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)

    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format='GLB',
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_image_format='JPEG',
        export_image_quality=88,
        export_vertex_color='ACTIVE',
        export_animations=True,
        export_animation_mode='ACTIONS',
        export_morph=True,
        export_morph_normal=True,
        export_skins=True,
        export_optimize_animation_size=True,
    )
    size_kb = os.path.getsize(OUT_GLB) / 1024.0
    print(f"[Export] Saved v2 GLB: {OUT_GLB} ({size_kb:.1f} KB) in {time.time()-t_start:.2f}s")


if __name__ == "__main__":
    main()
