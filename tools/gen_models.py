#!/usr/bin/env python3
"""Generate all OpenSurfers low-poly assets with Blender's Python API (bpy).

Run with:  python3 tools/gen_models.py   (requires `pip install bpy`)

Outputs GLB files into assets/ and preview renders into tools/previews/.
Style: bright saturated cartoon low-poly — rounded primitives, flat colors,
no textures. Character rigs are hierarchical with joint origins so the
three.js runtime can animate them procedurally.
"""
import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
ASSETS = os.path.join(ROOT, "assets")
PREVIEWS = os.path.join(HERE, "previews")
os.makedirs(ASSETS, exist_ok=True)
os.makedirs(PREVIEWS, exist_ok=True)

# ----------------------------------------------------------------------------
# scene bootstrap
# ----------------------------------------------------------------------------

def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

reset_scene()

# ----------------------------------------------------------------------------
# material helpers
# ----------------------------------------------------------------------------

_MAT_CACHE = {}

def mat(name, color, rough=0.9):
    """Flat cartoon material (full roughness, no specular shine)."""
    if name in _MAT_CACHE:
        return _MAT_CACHE[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = 0.0
    _MAT_CACHE[name] = m
    return m

def C(hexstr):
    hexstr = hexstr.lstrip("#")
    if len(hexstr) == 3:
        hexstr = "".join(ch * 2 for ch in hexstr)
    srgb = [int(hexstr[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    # convert sRGB -> linear so GLB/three colors match the intent
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return tuple(lin)

# ----------------------------------------------------------------------------
# primitive helpers (all in local space; object origin stays where placed)
# ----------------------------------------------------------------------------

def _finish(obj, name, material, smooth=False, bevel=0.0):
    obj.name = name
    obj.data.materials.clear()
    obj.data.materials.append(material)
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    if bevel > 0:
        mod = obj.modifiers.new("bev", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
    return obj

def box(name, size, loc, material, rot=(0, 0, 0), bevel=0.02, smooth=False):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.scale = (size[0], size[1], size[2])
    bpy.ops.object.transform_apply(scale=True)
    return _finish(obj, name, material, smooth, bevel)

def sphere(name, r, loc, material, scale=(1, 1, 1), rot=(0, 0, 0), seg=14):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=seg, ring_count=max(6, seg // 2),
                                         location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    return _finish(obj, name, material, smooth=True)

def cyl(name, r, depth, loc, material, rot=(0, 0, 0), seg=12, scale=None):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, vertices=seg,
                                        location=loc, rotation=rot)
    obj = bpy.context.active_object
    if scale:
        obj.scale = scale
        bpy.ops.object.transform_apply(scale=True)
    return _finish(obj, name, material, smooth=True)

def cone(name, r, depth, loc, material, rot=(0, 0, 0), seg=10):
    bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=0, depth=depth, vertices=seg,
                                    location=loc, rotation=rot)
    return _finish(bpy.context.active_object, name, material, smooth=True)

def torus(name, R, r, loc, material, rot=(0, 0, 0), seg=16, rseg=8):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r,
                                     major_segments=seg, minor_segments=rseg,
                                     location=loc, rotation=rot)
    return _finish(bpy.context.active_object, name, material, smooth=True)

def star_prism(name, r_out, r_in, depth, loc, material, plane="XY"):
    """Extruded 5-point star built with from_pydata (no ops needed).

    Caps use a triangle fan from the center so the non-convex star
    triangulates correctly.
    """
    verts, faces = [], []
    ring_b, ring_f = [], []
    for k in range(10):
        ang = math.pi / 2 + k * math.pi / 5
        rad = r_out if k % 2 == 0 else r_in
        x, y = rad * math.cos(ang), rad * math.sin(ang)
        if plane == "XY":
            verts.append((x, y, -depth / 2)); ring_b.append(len(verts) - 1)
            verts.append((x, y, depth / 2));  ring_f.append(len(verts) - 1)
        else:  # XZ
            verts.append((x, 0, y - depth / 2)); ring_b.append(len(verts) - 1)
            verts.append((x, 0, y + depth / 2)); ring_f.append(len(verts) - 1)
    cb = len(verts); verts.append((0, 0, -depth / 2) if plane == "XY" else (0, -depth / 2, 0))
    cf = len(verts); verts.append((0, 0, depth / 2) if plane == "XY" else (0, depth / 2, 0))
    for k in range(10):
        k1 = (k + 1) % 10
        faces.append((ring_b[k], ring_b[k1], ring_f[k1], ring_f[k]))   # side
        faces.append((cb, ring_b[k1], ring_b[k]))                      # back fan
        faces.append((cf, ring_f[k], ring_f[k1]))                      # front fan
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    bpy.context.collection.objects.link(obj)
    return _finish(obj, name, material)

def empty(name, loc=(0, 0, 0)):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    bpy.context.collection.objects.link(e)
    # matrix_world is stale until the depsgraph evaluates; joint parenting
    # below relies on it, so force an update.
    bpy.context.view_layer.update()
    return e

def parent(child, par, keep_world=False):
    if keep_world:
        child.parent = par
        child.matrix_parent_inverse = par.matrix_world.inverted()
    else:
        child.parent = par

# shared palette -------------------------------------------------------------
P = {
    "skin":      mat("skin", C("#e8b48c")),
    "capWhite":  mat("capWhite", C("#f4f4f4")),
    "capRed":    mat("capRed", C("#d93a2b")),
    "hoodie":    mat("hoodie", C("#e8e6e1")),
    "denim":     mat("denim", C("#5b7fb6")),
    "jeans":     mat("jeans", C("#4a6fa5")),
    "shoe":      mat("shoe", C("#f2f2f2")),
    "shoeAccent":mat("shoeAccent", C("#3fa65c")),
    "dark":      mat("dark", C("#2b2b33")),
    "guardGreen":mat("guardGreen", C("#6d8f3a")),
    "guardBrown":mat("guardBrown", C("#7a5230")),
    "dogWhite":  mat("dogWhite", C("#efefef")),
    "dogRed":    mat("dogRed", C("#c33")),
    "trainBody": mat("trainBody", C("#c8c8c8")),   # recolored at runtime
    "trainTrim": mat("trainTrim", C("#e8762c")),
    "trainRoof": mat("trainRoof", C("#d9d9d9")),
    "trainWin":  mat("trainWin", C("#27404d")),
    "steel":     mat("steel", C("#8f969c")),
    "red":       mat("red", C("#d93a2b")),
    "white":     mat("white", C("#f5f5f5")),
    "gold":      mat("gold", C("#f5b301")),
    "goldDark":  mat("goldDark", C("#c78d02")),
    "wood":      mat("wood", C("#8a5a33")),
    "leaf1":     mat("leaf1", C("#4fae4d")),
    "leaf2":     mat("leaf2", C("#7ccf5e")),
    "bldA":      mat("bldA", C("#e8c78f")),
    "bldB":      mat("bldB", C("#d97b5f")),
    "lampWarm":  mat("lampWarm", C("#ffd980")),
    "magnetRed": mat("magnetRed", C("#d93a2b")),
    "magnetBlue":mat("magnetBlue", C("#3a6fe8")),
    "jetOrange": mat("jetOrange", C("#e8762c")),
    "jetBlue":   mat("jetBlue", C("#3a6fe8")),
    "boardRed":  mat("boardRed", C("#e04338")),
    "keyGold":   mat("keyGold", C("#f5b301")),
}

GROUPS = {}  # name -> list of objects, for export & previews

def group(name, objs):
    GROUPS[name] = objs

# ----------------------------------------------------------------------------
# character (Jake-like) — hierarchical, joint origins
# ----------------------------------------------------------------------------

def _attach(meshes, joint):
    """Parent the given meshes to joint, keeping their world transform."""
    for o in meshes:
        o.parent = joint
        o.matrix_parent_inverse = joint.matrix_world.inverted()

def build_character():
    root = empty("character_root")
    # legs (joint origin at hip)
    for side, sx in (("l", 1), ("r", -1)):
        x = 0.11 * sx
        leg = empty(f"leg_{side}", (x, 0, 0.80))
        _attach([
            box("thigh", (0.16, 0.18, 0.42), (x, 0, 0.59), P["jeans"], bevel=0.03),
            box("shin", (0.14, 0.16, 0.34), (x, 0, 0.24), P["jeans"], bevel=0.03),
            box("shoe", (0.17, 0.32, 0.12), (x, 0.05, 0.04), P["shoe"], bevel=0.03),
            box("shoeStripe", (0.175, 0.12, 0.05), (x, 0.06, 0.08), P["shoeAccent"], bevel=0.01),
        ], leg)
        parent(leg, root, keep_world=True)
    # torso (joint origin at waist)
    torso = empty("torso", (0, 0, 0.80))
    _attach([
        box("chest", (0.40, 0.26, 0.50), (0, 0, 1.08), P["hoodie"], bevel=0.05),
        box("vest", (0.44, 0.30, 0.38), (0, 0, 1.04), P["denim"], bevel=0.04),
        box("belt", (0.41, 0.27, 0.07), (0, 0, 0.82), P["dark"], bevel=0.02),
        sphere("hood", 0.17, (0, -0.15, 1.30), P["hoodie"], scale=(1, 0.8, 0.9)),
    ], torso)
    parent(torso, root, keep_world=True)
    # head (joint origin at neck)
    head = empty("head", (0, 0, 1.34))
    _attach([
        sphere("skull", 0.17, (0, 0, 1.48), P["skin"], scale=(1, 0.95, 1.05)),
        sphere("ear_l", 0.045, (0.16, 0, 1.48), P["skin"]),
        sphere("ear_r", 0.045, (-0.16, 0, 1.48), P["skin"]),
        sphere("eye_l", 0.022, (0.065, 0.15, 1.51), P["dark"]),
        sphere("eye_r", 0.022, (-0.065, 0.15, 1.51), P["dark"]),
        sphere("nose", 0.03, (0, 0.165, 1.45), P["skin"]),
        sphere("cap", 0.185, (0, -0.01, 1.54), P["capWhite"], scale=(1, 1, 0.75)),
        box("capBrim", (0.20, 0.16, 0.035), (0, 0.17, 1.525), P["capRed"], bevel=0.015),
        box("capPatch", (0.10, 0.02, 0.07), (0, 0.165, 1.58), P["capRed"], bevel=0.01),
    ], head)
    parent(head, torso, keep_world=True)
    # arms (joint origin at shoulder)
    for side, sx in (("l", 1), ("r", -1)):
        x = 0.26 * sx
        arm = empty(f"arm_{side}", (x, 0, 1.26))
        _attach([
            box("sleeve", (0.12, 0.14, 0.34), (x, 0, 1.09), P["hoodie"], bevel=0.03),
            sphere("hand", 0.06, (x, 0, 0.89), P["skin"]),
        ], arm)
        parent(arm, torso, keep_world=True)
    group("character", [root])
    return root

# ----------------------------------------------------------------------------
# guard + dog
# ----------------------------------------------------------------------------

def build_guard():
    root = empty("guard_root")
    for side, sx in (("l", 1), ("r", -1)):
        x = 0.14 * sx
        leg = empty(f"leg_{side}", (x, 0, 0.46))
        _attach([
            box("pant", (0.18, 0.20, 0.36), (x, 0, 0.28), P["guardBrown"], bevel=0.03),
            box("boot", (0.20, 0.30, 0.12), (x, 0.04, 0.06), P["dark"], bevel=0.03),
        ], leg)
        parent(leg, root, keep_world=True)
    torso = empty("torso", (0, 0, 0.46))
    _attach([
        sphere("belly", 0.36, (0, 0.02, 0.72), P["guardGreen"], scale=(1.05, 0.95, 0.95)),
        box("zip", (0.03, 0.02, 0.5), (0, 0.35, 0.72), P["dark"], bevel=0),
        box("collar", (0.30, 0.26, 0.08), (0, 0, 0.98), P["guardGreen"], bevel=0.02),
    ], torso)
    parent(torso, root, keep_world=True)
    head = empty("head", (0, 0, 1.02))
    _attach([
        sphere("skull", 0.17, (0, 0.02, 1.14), P["skin"], scale=(1, 1, 0.95)),
        sphere("eye_l", 0.02, (0.07, 0.16, 1.18), P["dark"]),
        sphere("eye_r", 0.02, (-0.07, 0.16, 1.18), P["dark"]),
        box("mustache", (0.16, 0.06, 0.05), (0, 0.16, 1.10), P["dark"], bevel=0.01),
        cyl("capTop", 0.19, 0.10, (0, 0, 1.28), P["guardGreen"], seg=12),
        box("capBrim", (0.24, 0.18, 0.03), (0, 0.16, 1.24), P["dark"], bevel=0.01),
        box("badge", (0.05, 0.02, 0.05), (0, 0.185, 1.29), P["gold"], bevel=0),
    ], head)
    parent(head, torso, keep_world=True)
    for side, sx in (("l", 1), ("r", -1)):
        x = 0.36 * sx
        arm = empty(f"arm_{side}", (x, 0, 0.86))
        _attach([
            box("sleeve", (0.14, 0.15, 0.32), (x, 0, 0.70), P["guardGreen"], bevel=0.03),
            sphere("hand", 0.065, (x, 0, 0.51), P["skin"]),
        ], arm)
        parent(arm, torso, keep_world=True)
    group("guard", [root])
    return root

def build_dog():
    root = empty("dog_root")
    box("body", (0.22, 0.46, 0.24), (0, 0, 0.30), P["dogWhite"], bevel=0.05)
    box("head", (0.20, 0.20, 0.20), (0, 0.28, 0.44), P["dogWhite"], bevel=0.05)
    box("snout", (0.12, 0.12, 0.10), (0, 0.40, 0.40), P["dogWhite"], bevel=0.03)
    box("noseTip", (0.05, 0.03, 0.04), (0, 0.46, 0.41), P["dark"], bevel=0.01)
    box("ear_l", (0.05, 0.03, 0.12), (0.09, 0.26, 0.56), P["dogWhite"], bevel=0.01)
    box("ear_r", (0.05, 0.03, 0.12), (-0.09, 0.26, 0.56), P["dogWhite"], bevel=0.01)
    sphere("eye_l", 0.02, (0.07, 0.37, 0.48), P["dark"])
    sphere("eye_r", 0.02, (-0.07, 0.37, 0.48), P["dark"])
    box("collar", (0.21, 0.07, 0.21), (0, 0.22, 0.38), P["dogRed"], bevel=0.02)
    box("tail", (0.05, 0.16, 0.05), (0, -0.27, 0.40), P["dogWhite"], bevel=0.01, rot=(0.6, 0, 0))
    for sx in (1, -1):
        for sy in (1, -1):
            box("leg", (0.06, 0.07, 0.22), (0.08 * sx, 0.15 * sy, 0.11), P["dogWhite"], bevel=0.01)
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.parent is None:
            o.parent = root
            o.matrix_parent_inverse = root.matrix_world.inverted()
    group("dog", [root])
    return root

# ----------------------------------------------------------------------------
# train car
# ----------------------------------------------------------------------------

def build_train():
    root = empty("train_root")
    box("body", (2.0, 7.0, 1.9), (0, 0, 1.35), P["trainBody"], bevel=0.12)
    box("roof", (1.9, 6.9, 0.3), (0, 0, 2.42), P["trainRoof"], bevel=0.14)
    box("winStrip", (2.04, 6.2, 0.55), (0, 0, 1.80), P["trainWin"], bevel=0.04)
    box("stripe", (2.04, 7.0, 0.20), (0, 0, 0.78), P["trainTrim"], bevel=0.02)
    box("chassis", (1.7, 6.6, 0.5), (0, 0, 0.35), P["dark"], bevel=0.04)
    for sx in (1, -1):
        for sy in (1, -1):
            cyl("wheel", 0.34, 0.25, (0.85 * sx, 2.2 * sy, 0.34), P["dark"],
                rot=(0, math.pi / 2, 0))
        box("door", (0.06, 0.9, 1.5), (1.0 * sx, 1.6, 1.25), P["trainTrim"], bevel=0.02)
    box("windshield", (1.6, 0.08, 0.7), (0, -3.5, 1.9), P["trainWin"], bevel=0.06)
    for sx in (1, -1):
        box("headlight", (0.22, 0.06, 0.14), (0.62 * sx, -3.52, 1.0), P["lampWarm"], bevel=0.02)
    box("frontBumper", (1.9, 0.15, 0.35), (0, -3.5, 0.55), P["dark"], bevel=0.04)
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.parent is None:
            o.parent = root
            o.matrix_parent_inverse = root.matrix_world.inverted()
    group("train", [root])
    return root

# ----------------------------------------------------------------------------
# barriers
# ----------------------------------------------------------------------------

def build_barrier():
    root = empty("barrier_root")
    for sx in (1, -1):
        box("post", (0.09, 0.09, 0.95), (0.85 * sx, 0, 0.47), P["steel"], bevel=0.02)
    box("panel", (1.9, 0.10, 0.72), (0, 0, 0.62), P["white"], bevel=0.02)
    for i in range(5):
        x = -0.76 + i * 0.38
        box("stripe", (0.19, 0.12, 0.72), (x, 0, 0.62), P["red"] if i % 2 == 0 else P["white"], bevel=0.01)
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.parent is None:
            o.parent = root
            o.matrix_parent_inverse = root.matrix_world.inverted()
    group("barrier", [root])
    return root

def build_lowbar():
    root = empty("lowbar_root")
    for sx in (1, -1):
        box("post", (0.10, 0.10, 1.40), (0.92 * sx, 0, 0.70), P["steel"], bevel=0.02)
    box("bar", (1.94, 0.12, 0.18), (0, 0, 1.20), P["white"], bevel=0.02)
    for i in range(5):
        x = -0.78 + i * 0.39
        box("stripe", (0.195, 0.14, 0.18), (x, 0, 1.20), P["red"] if i % 2 == 0 else P["white"], bevel=0.01)
    box("sign", (0.5, 0.06, 0.3), (0, 0, 1.45), P["capRed"], bevel=0.02)
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.parent is None:
            o.parent = root
            o.matrix_parent_inverse = root.matrix_world.inverted()
    group("lowbar", [root])
    return root

# ----------------------------------------------------------------------------
# pickups
# ----------------------------------------------------------------------------

def build_coin():
    root = empty("coin_root")
    cyl("disc", 0.30, 0.06, (0, 0, 0), P["gold"], rot=(math.pi / 2, 0, 0), seg=16)
    torus("rim", 0.30, 0.035, (0, 0, 0), P["goldDark"], rot=(math.pi / 2, 0, 0))
    star_prism("starF", 0.19, 0.085, 0.09, (0, 0, 0), P["goldDark"], plane="XZ")
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.parent is None:
            o.parent = root
            o.matrix_parent_inverse = root.matrix_world.inverted()
    group("coin", [root])
    return root

def build_magnet():
    root = empty("magnet_root")
    torus("arc", 0.26, 0.10, (0, 0, 0.10), P["magnetRed"], rot=(0, 0, 0))
    # cut look: cover bottom half with two poles instead
    box("poleL", (0.20, 0.20, 0.22), (0.26, 0, -0.16), P["magnetRed"], bevel=0.02)
    box("poleR", (0.20, 0.20, 0.22), (-0.26, 0, -0.16), P["magnetRed"], bevel=0.02)
    box("tipL", (0.20, 0.20, 0.10), (0.26, 0, -0.30), P["white"], bevel=0.02)
    box("tipR", (0.20, 0.20, 0.10), (-0.26, 0, -0.30), P["white"], bevel=0.02)
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.parent is None:
            o.parent = root
            o.matrix_parent_inverse = root.matrix_world.inverted()
    group("power_magnet", [root])
    return root

def build_jetpack():
    root = empty("jetpack_root")
    box("frame", (0.34, 0.16, 0.42), (0, 0.10, 0), P["jetBlue"], bevel=0.04)
    for sx in (1, -1):
        cyl("tank", 0.09, 0.40, (0.13 * sx, -0.06, 0.02), P["jetOrange"])
        cone("nozzle", 0.07, 0.12, (0.13 * sx, -0.06, -0.26), P["dark"], rot=(math.pi, 0, 0))
        cone("flame", 0.05, 0.16, (0.13 * sx, -0.06, -0.38), P["lampWarm"], rot=(math.pi, 0, 0))
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.parent is None:
            o.parent = root
            o.matrix_parent_inverse = root.matrix_world.inverted()
    group("power_jetpack", [root])
    return root

def build_sneakers():
    root = empty("sneakers_root")
    box("sole", (0.16, 0.40, 0.08), (0, 0, -0.10), P["white"], bevel=0.03)
    box("upper", (0.15, 0.26, 0.14), (0, -0.06, 0.0), P["jetBlue"], bevel=0.04)
    sphere("toe", 0.08, (0, 0.14, -0.06), P["white"], scale=(1, 1, 0.8))
    box("wingL", (0.02, 0.16, 0.10), (0.10, -0.05, 0.10), P["gold"], bevel=0.01, rot=(0, 0, -0.4))
    box("wingR", (0.02, 0.16, 0.10), (-0.10, -0.05, 0.10), P["gold"], bevel=0.01, rot=(0, 0, 0.4))
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.parent is None:
            o.parent = root
            o.matrix_parent_inverse = root.matrix_world.inverted()
    group("power_sneakers", [root])
    return root

def build_x2():
    root = empty("x2_root")
    star_prism("starBack", 0.30, 0.135, 0.06, (0, 0, 0), P["goldDark"], plane="XZ")
    star_prism("starFront", 0.24, 0.11, 0.10, (0, 0, 0), P["gold"], plane="XZ")
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.parent is None:
            o.parent = root
            o.matrix_parent_inverse = root.matrix_world.inverted()
    group("power_x2", [root])
    return root

def build_hoverboard():
    root = empty("hoverboard_root")
    box("deck", (0.34, 0.95, 0.05), (0, 0, 0), P["boardRed"], bevel=0.02)
    sphere("nose", 0.17, (0, 0.50, 0.03), P["boardRed"], scale=(1, 1, 0.35))
    sphere("tail", 0.17, (0, -0.50, 0.03), P["boardRed"], scale=(1, 1, 0.35))
    box("stripe1", (0.36, 0.10, 0.055), (0, 0.18, 0), P["white"], bevel=0.01)
    box("stripe2", (0.36, 0.10, 0.055), (0, -0.18, 0), P["white"], bevel=0.01)
    box("fin", (0.06, 0.30, 0.10), (0, 0, -0.07), P["jetBlue"], bevel=0.02)
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.parent is None:
            o.parent = root
            o.matrix_parent_inverse = root.matrix_world.inverted()
    group("hoverboard", [root])
    return root

def build_key():
    root = empty("key_root")
    torus("bow", 0.10, 0.035, (0, 0.16, 0), P["keyGold"], rot=(0, 0, 0))
    cyl("shaft", 0.03, 0.26, (0, -0.05, 0), P["keyGold"], rot=(0, 0, 0))
    box("tooth1", (0.10, 0.05, 0.04), (0.05, -0.16, 0), P["keyGold"], bevel=0.01)
    box("tooth2", (0.08, 0.05, 0.04), (0.04, -0.10, 0), P["keyGold"], bevel=0.01)
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.parent is None:
            o.parent = root
            o.matrix_parent_inverse = root.matrix_world.inverted()
    group("key", [root])
    return root

# ----------------------------------------------------------------------------
# environment props
# ----------------------------------------------------------------------------

def build_tree():
    root = empty("tree_root")
    cyl("trunk", 0.10, 0.6, (0, 0, 0.3), P["wood"], seg=8)
    sphere("leafA", 0.5, (0, 0, 0.95), P["leaf1"], scale=(1, 1, 1.1))
    sphere("leafB", 0.32, (0.22, 0.1, 1.3), P["leaf2"])
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.parent is None:
            o.parent = root
            o.matrix_parent_inverse = root.matrix_world.inverted()
    group("tree", [root])
    return root

def build_building_a():
    root = empty("building_a_root")
    box("shell", (3.6, 3.6, 5.0), (0, 0, 2.5), P["bldA"], bevel=0.05)
    box("roof", (3.8, 3.8, 0.25), (0, 0, 5.05), P["bldB"], bevel=0.04)
    for i in range(3):
        box("win", (0.7, 0.06, 0.9), (-1.0 + i, -1.82, 3.6 - (i % 2) * 1.6), P["trainWin"], bevel=0.02)
        box("win", (0.7, 0.06, 0.9), (-1.0 + i, -1.82, 1.8 + (i % 2) * 0.8), P["trainWin"], bevel=0.02)
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.parent is None:
            o.parent = root
            o.matrix_parent_inverse = root.matrix_world.inverted()
    group("building_a", [root])
    return root

def build_building_b():
    root = empty("building_b_root")
    box("shell", (3.0, 3.0, 3.4), (0, 0, 1.7), P["bldB"], bevel=0.05)
    box("roof", (3.2, 3.2, 0.22), (0, 0, 3.45), P["bldA"], bevel=0.04)
    box("door", (0.8, 0.06, 1.2), (0, -1.52, 0.6), P["wood"], bevel=0.02)
    box("win", (0.8, 0.06, 0.7), (0.9, -1.52, 1.9), P["trainWin"], bevel=0.02)
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.parent is None:
            o.parent = root
            o.matrix_parent_inverse = root.matrix_world.inverted()
    group("building_b", [root])
    return root

def build_lamp():
    root = empty("lamp_root")
    cyl("pole", 0.05, 2.8, (0, 0, 1.4), P["steel"], seg=8)
    box("arm", (0.06, 0.5, 0.06), (0, 0.22, 2.78), P["steel"], bevel=0.01)
    box("head", (0.14, 0.30, 0.10), (0, 0.42, 2.74), P["lampWarm"], bevel=0.02)
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.parent is None:
            o.parent = root
            o.matrix_parent_inverse = root.matrix_world.inverted()
    group("lamp", [root])
    return root

def build_fence():
    root = empty("fence_root")
    for sx in (-1, 1):
        box("post", (0.08, 0.08, 1.0), (2.0 * sx, 0, 0.5), P["wood"], bevel=0.01)
    for z in (0.45, 0.8):
        box("slat", (4.0, 0.05, 0.14), (0, 0, z), P["wood"], bevel=0.01)
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.parent is None:
            o.parent = root
            o.matrix_parent_inverse = root.matrix_world.inverted()
    group("fence", [root])
    return root

# ----------------------------------------------------------------------------
# export + previews
# ----------------------------------------------------------------------------

def export_group(name):
    objs = GROUPS[name]
    bpy.ops.object.select_all(action="DESELECT")
    def walk(o):
        o.select_set(True)
        for c in o.children:
            walk(c)
    for o in objs:
        walk(o)
    path = os.path.join(ASSETS, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True,
                              export_format="GLB", export_apply=True,
                              export_animations=False, export_yup=True)
    return path

def setup_preview_env():
    world = bpy.data.worlds.get("World") or bpy.data.worlds.new("World")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.55, 0.75, 0.95, 1)
        bg.inputs[1].default_value = 1.0
    sun_data = bpy.data.lights.new("sun", "SUN")
    sun_data.energy = 3.0
    sun = bpy.data.objects.new("sun", sun_data)
    sun.rotation_euler = (math.radians(50), math.radians(-20), math.radians(30))
    bpy.context.collection.objects.link(sun)
    return sun

def render_preview(name):
    objs = GROUPS[name]
    # hide everything not in this group
    all_objs = set()
    def collect(o):
        all_objs.add(o)
        for c in o.children:
            collect(c)
    for o in objs:
        collect(o)
    for o in bpy.data.objects:
        o.hide_render = o not in all_objs and o.type in {"MESH", "EMPTY"}
    # bbox
    mins = Vector((1e9, 1e9, 1e9)); maxs = Vector((-1e9, -1e9, -1e9))
    for o in all_objs:
        if o.type != "MESH":
            continue
        for corner in o.bound_box:
            wc = o.matrix_world @ Vector(corner)
            mins = Vector(map(min, mins, wc)); maxs = Vector(map(max, maxs, wc))
    center = (mins + maxs) / 2
    size = max((maxs - mins).length, 0.5)
    cam_data = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = center + Vector((size * 0.9, size * 1.1, size * 0.55))
    direction = center - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    cam_data.lens = 50
    bpy.context.scene.camera = cam
    scene = bpy.context.scene
    scene.render.resolution_x = 400
    scene.render.resolution_y = 400
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = os.path.join(PREVIEWS, name + ".png")
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam, do_unlink=True)
    for o in bpy.data.objects:
        o.hide_render = False

def main():
    builders = [
        build_character, build_guard, build_dog, build_train,
        build_barrier, build_lowbar, build_coin, build_magnet,
        build_jetpack, build_sneakers, build_x2, build_hoverboard,
        build_key, build_tree, build_building_a, build_building_b,
        build_lamp, build_fence,
    ]
    setup_preview_env()
    for b in builders:
        b()
    for name in list(GROUPS):
        path = export_group(name)
        print("exported", path, os.path.getsize(path), "bytes")
        render_preview(name)
    print("DONE")

if __name__ == "__main__":
    main()