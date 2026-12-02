"""blender_generate_episode.py - Unified Blender 5.2.5 LTS asset generator for AI Vid Gen.

Supports:
  - --mode stills_8bit : 480x270 beveled 3D + Freestyle 1px outline -> assets/stills_8bit/scene_NN.png
  - --mode stills_3d   : 1280x720 smooth studio/cutaway 3D still   -> assets/stills/<fileName>
  - --mode clips_3d    : 960x540 24fps animated 3D MP4 clip        -> assets/clips/<fileName>

Usage:
    blender -b -P scripts/blender_generate_episode.py -- episodes/<id> --mode stills_8bit [--file scene_01.png] [--force]
    blender -b -P scripts/blender_generate_episode.py -- episodes/<id> --mode stills_3d [--file ...] [--force]
    blender -b -P scripts/blender_generate_episode.py -- episodes/<id> --mode clips_3d [--file ...] [--force]
"""
import argparse
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
parser = argparse.ArgumentParser()
parser.add_argument("episode_dir")
parser.add_argument("--mode", choices=["stills_8bit", "stills_3d", "clips_3d"], default="stills_8bit")
parser.add_argument("--file", default="")
parser.add_argument("--force", action="store_true")
args = parser.parse_args(argv)

ep_dir = Path(args.episode_dir).resolve()
ep_json_path = ep_dir / "episode.json"
if not ep_json_path.exists():
    sys.exit(f"episode.json tidak ditemukan di {ep_dir}")

episode = json.loads(ep_json_path.read_text(encoding="utf-8"))
preset = episode.get("pixelPreset") or "engineering_hud"

all_beats = [
    *(episode.get("intro", {}).get("beats") or []),
    *[b for m in (episode.get("modules") or []) for b in (m.get("beats") or [])],
    *(episode.get("outro", {}).get("beats") or []),
]


def detect_rig(beat):
    txt = " ".join([
        str(beat.get("chapter", {}).get("line1", "")),
        str(beat.get("chapter", {}).get("line2", "")),
        str(beat.get("narration", "")),
        str(beat.get("visual", {}).get("prompt", "")),
    ]).lower()
    if re.search(r"molekul|gesekan atmosfer|berudara|dibanding|drag|split", txt):
        return "vacuum_vs_air"
    if re.search(r"bendera|tiang|pendulum|flag|berkibar|inersia", txt):
        return "lunar_flag"
    if re.search(r"bintang|exposure|eksposur|kamera|hasselblad|lensa|shutter|aperture|gelap|silau", txt):
        return "camera_lens"
    if re.search(r"bayangan|shadow|kontur|kawah|berbukit|sejajar|perspektif|wide-angle|lereng", txt):
        return "shadow_craters"
    if re.search(r"motor|magnet|kumparan|baterai|coil|cell|sikat", txt):
        return "dc_motor"
    if preset == "biology_cutaway":
        return "bio_cutaway"
    return "gears_cutaway"


def collect_queue():
    items = []
    if args.mode == "stills_8bit":
        for idx, b in enumerate(all_beats):
            fname = f"scene_{idx + 1:02d}.png"
            dest = ep_dir / "assets" / "stills_8bit" / fname
            items.append({"fileName": fname, "src": f"assets/stills_8bit/{fname}", "dest": dest, "beat": b, "idx": idx})
    else:
        want_kind = "veo_video" if args.mode == "clips_3d" else "still_3d"
        seen = set()
        for idx, b in enumerate(all_beats):
            v = b.get("visual") or {}
            src = v.get("src") or ""
            if v.get("kind") != want_kind or not src or src in seen:
                continue
            seen.add(src)
            fname = Path(src).name
            items.append({"fileName": fname, "src": src, "dest": ep_dir / src, "beat": b, "idx": idx})

    if args.file:
        items = [it for it in items if it["fileName"] == args.file]
    if not args.force:
        items = [it for it in items if not it["dest"].exists()]
    return items


queue = collect_queue()
if not queue:
    print(f"[Blender] Tidak ada aset {args.mode} yang perlu digenerate (semua sudah Ready).", flush=True)
    sys.exit(0)

print(f"[Blender] Mode={args.mode} | Preset={preset} | Queue={len(queue)} item(s) (0 credits)", flush=True)


def make_mat(name, rgba, roughness=0.32, metallic=0.12, emission=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Alpha" in bsdf.inputs and alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
    if emission > 0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = rgba
        bsdf.inputs["Emission Strength"].default_value = emission
    return mat


def add_bevel(obj, width=0.02, segments=2):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(32)
    for p in obj.data.polygons:
        p.use_smooth = True


def build_gear(name, radius, teeth, thickness, mat, hole_r=0.14):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    r_root, r_tip = radius * 0.85, radius * 1.06
    z0, z1 = -thickness / 2, thickness / 2
    top_o, bot_o, top_i, bot_i = [], [], [], []
    for i in range(teeth):
        ba = (i / teeth) * math.tau
        st = math.tau / teeth
        for ang, rad in [(ba, r_root), (ba + st * 0.22, r_root), (ba + st * 0.34, r_tip), (ba + st * 0.66, r_tip), (ba + st * 0.78, r_root)]:
            x, y = math.cos(ang) * rad, math.sin(ang) * rad
            top_o.append(bm.verts.new((x, y, z1)))
            bot_o.append(bm.verts.new((x, y, z0)))
    n = len(top_o)
    for k in range(n):
        a = (k / n) * math.tau
        top_i.append(bm.verts.new((math.cos(a) * hole_r, math.sin(a) * hole_r, z1)))
        bot_i.append(bm.verts.new((math.cos(a) * hole_r, math.sin(a) * hole_r, z0)))
    for k in range(n):
        kn = (k + 1) % n
        bm.faces.new((top_o[k], top_o[kn], top_i[kn], top_i[k]))
        bm.faces.new((bot_o[kn], bot_o[k], bot_i[k], bot_i[kn]))
        bm.faces.new((bot_o[k], bot_o[kn], top_o[kn], top_o[k]))
        bm.faces.new((top_i[k], top_i[kn], bot_i[kn], bot_i[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    add_bevel(obj, width=0.015, segments=2)
    return obj


def add_light(name, loc, target, energy, size, color=(1, 1, 1)):
    ld = bpy.data.lights.new(name, type="AREA")
    ld.energy = energy
    ld.size = size
    ld.color = color
    lo = bpy.data.objects.new(name, ld)
    lo.location = loc
    bpy.context.collection.objects.link(lo)
    lo.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return lo


def setup_scene(is_8bit, is_clip, beat_theme="cutaway"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    if hasattr(sc, "eevee"):
        sc.eevee.taa_render_samples = 16 if not is_clip else 8
    sc.render.resolution_x = 480 if is_8bit else (960 if is_clip else 1280)
    sc.render.resolution_y = 270 if is_8bit else (540 if is_clip else 720)
    sc.render.resolution_percentage = 100
    sc.render.fps = 24
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.exposure = 0.1

    # World background color tailored to preset/theme
    world = bpy.data.worlds.new("World")
    sc.world = world
    bg = world.node_tree.nodes.get("Background")
    if is_8bit:
        bg_map = {
            "biology_cutaway": (0.04, 0.02, 0.08, 1.0),
            "glow_sketch": (0.01, 0.01, 0.02, 1.0),
            "chalkboard": (0.04, 0.11, 0.07, 1.0),
            "flat_vector": (0.03, 0.05, 0.16, 1.0),
            "minimal_line": (0.0, 0.0, 0.0, 1.0),
        }
        bg.inputs[0].default_value = bg_map.get(preset, (0.02, 0.05, 0.12, 1.0))
        bg.inputs[1].default_value = 0.85
        # Crisp 1px Freestyle outlines for 8-bit CAD look
        sc.render.use_freestyle = True
        sc.render.line_thickness_mode = "ABSOLUTE"
        sc.render.line_thickness = 1.0
        vl = sc.view_layers[0]
        vl.use_freestyle = True
        fs = vl.freestyle_settings.linesets.new("Outline")
        fs.select_silhouette = True
        fs.select_crease = True
        fs.select_border = True
        fs.linestyle.color = (0.95, 0.78, 0.25) if preset == "glow_sketch" else ((0.95, 0.98, 0.95) if preset in ("chalkboard", "minimal_line") else (0.04, 0.07, 0.14))
        fs.linestyle.thickness = 1.15
    else:
        bg.inputs[0].default_value = (0.78, 0.80, 0.84, 1.0) if beat_theme == "studio" else (0.03, 0.06, 0.14, 1.0)
        bg.inputs[1].default_value = 0.95 if beat_theme == "studio" else 0.75

    add_light("Key", (4.0, -5.0, 4.8), (0, 0, 0.2), energy=280, size=3.5, color=(1.0, 0.98, 0.94))
    add_light("Rim", (-4.5, 3.0, 2.5), (0, 0, 0.2), energy=190, size=2.6, color=(0.45, 0.82, 1.0))
    add_light("Fill", (-2.5, -4.0, -2.0), (0, 0, 0.0), energy=85, size=3.0, color=(1.0, 0.82, 0.55))

    cd = bpy.data.cameras.new("Cam")
    cd.lens = 50
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    sc.camera = cam
    return sc, cam


def build_rig_objects(rig_name):
    """Builds story-matched beveled 3D objects and returns a dict of animated handles."""
    m_gold = make_mat("Gold", (0.98, 0.78, 0.12, 1.0), roughness=0.28, metallic=0.25)
    m_orange = make_mat("Orange", (0.95, 0.44, 0.10, 1.0), roughness=0.30, metallic=0.18)
    m_coral = make_mat("Coral", (0.92, 0.26, 0.36, 1.0), roughness=0.30, metallic=0.10)
    m_steel = make_mat("Steel", (0.80, 0.86, 0.92, 1.0), roughness=0.20, metallic=0.88)
    m_cyan = make_mat("Cyan", (0.18, 0.78, 0.98, 1.0), roughness=0.25, metallic=0.12, emission=0.25)
    m_lunar = make_mat("Lunar", (0.42, 0.45, 0.50, 1.0), roughness=0.85, metallic=0.05)
    m_white = make_mat("White", (0.94, 0.95, 0.97, 1.0), roughness=0.38, metallic=0.05)
    m_blue = make_mat("Blue", (0.14, 0.36, 0.88, 1.0), roughness=0.35, metallic=0.12)
    m_green = make_mat("Green", (0.16, 0.82, 0.42, 1.0), roughness=0.30, metallic=0.10, emission=0.3)

    handles = {}
    root = bpy.data.objects.new("RigRoot", None)
    bpy.context.collection.objects.link(root)
    handles["root"] = root

    if rig_name == "lunar_flag":
        # Sculpted lunar crater ground + beveled L-rod flagpole + rippled multi-strip flag
        bpy.ops.mesh.primitive_cylinder_add(vertices=36, radius=2.6, depth=0.35, location=(0, 0, -1.15))
        gnd = bpy.context.active_object
        gnd.data.materials.append(m_lunar)
        add_bevel(gnd, 0.04, 2)
        gnd.parent = root

        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.06, depth=2.3, location=(-0.75, 0, 0.1))
        pole = bpy.context.active_object
        pole.data.materials.append(m_steel)
        add_bevel(pole, 0.01, 2)
        pole.parent = root

        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.045, depth=1.65, location=(0.08, 0, 1.18))
        rod = bpy.context.active_object
        rod.rotation_euler = (0, math.pi / 2, 0)
        rod.data.materials.append(m_gold)
        add_bevel(rod, 0.01, 2)
        rod.parent = root

        flag_pivot = bpy.data.objects.new("FlagPivot", None)
        flag_pivot.location = (-0.70, 0, 1.12)
        bpy.context.collection.objects.link(flag_pivot)
        flag_pivot.parent = root
        handles["swing"] = flag_pivot

        for si in range(7):
            bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.14 + si * 0.21, math.sin(si * 0.8) * 0.06, -0.46))
            strip = bpy.context.active_object
            strip.scale = (0.11, 0.03, 0.45)
            strip.data.materials.append(m_blue if si < 2 else (m_coral if si % 2 == 0 else m_white))
            add_bevel(strip, 0.012, 2)
            strip.parent = flag_pivot

    elif rig_name == "camera_lens":
        # Detailed beveled Hasselblad-style camera body + multi-ring optical lens barrel + glowing aperture
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-0.55, 0, 0))
        body = bpy.context.active_object
        body.scale = (0.72, 0.68, 0.72)
        body.data.materials.append(m_steel)
        add_bevel(body, 0.06, 3)
        body.parent = root

        lens_grp = bpy.data.objects.new("Lens", None)
        lens_grp.location = (0.25, 0, 0)
        bpy.context.collection.objects.link(lens_grp)
        lens_grp.parent = root
        handles["spin_x"] = lens_grp

        for i, (rad, dep, mat_l) in enumerate([(0.56, 0.45, make_mat("BarrelDark", (0.10, 0.13, 0.19, 1.0), 0.35, 0.4)), (0.48, 0.75, m_steel), (0.42, 0.95, m_gold)]):
            bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=rad, depth=dep, location=(i * 0.25, 0, 0))
            ring = bpy.context.active_object
            ring.rotation_euler = (0, math.pi / 2, 0)
            ring.data.materials.append(mat_l)
            add_bevel(ring, 0.02, 2)
            ring.parent = lens_grp

        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.34, depth=0.12, location=(0.95, 0, 0))
        glass = bpy.context.active_object
        glass.rotation_euler = (0, math.pi / 2, 0)
        glass.data.materials.append(m_cyan)
        glass.parent = lens_grp

    elif rig_name == "vacuum_vs_air":
        # Split twin beveled chambers: left blue air molecules + amber pendulum, right clean green vacuum pendulum
        for side, col_m in [(-1.15, m_cyan), (1.15, m_green)]:
            bpy.ops.mesh.primitive_cube_add(size=1.0, location=(side, 0.4, 0))
            plate = bpy.context.active_object
            plate.scale = (0.95, 0.08, 1.15)
            plate.data.materials.append(make_mat(f"Plate{side}", (0.10, 0.14, 0.22, 1.0), 0.5, 0.2))
            add_bevel(plate, 0.03, 2)
            plate.parent = root

            piv = bpy.data.objects.new(f"Piv{side}", None)
            piv.location = (side, 0, 0.85)
            bpy.context.collection.objects.link(piv)
            piv.parent = root
            handles["swing_left" if side < 0 else "swing"] = piv

            bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.04, depth=1.1, location=(0, 0, -0.55))
            arm = bpy.context.active_object
            arm.data.materials.append(m_steel)
            arm.parent = piv

            bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=0.22, location=(0, 0, -1.12))
            bob = bpy.context.active_object
            bob.data.materials.append(col_m)
            for p in bob.data.polygons:
                p.use_smooth = True
            bob.parent = piv

        # Air molecule spheres on left side
        for i in range(10):
            ang = (i / 10) * math.tau
            bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.08, location=(-1.15 + math.cos(ang) * 0.65, -0.15, math.sin(ang) * 0.65))
            mol = bpy.context.active_object
            mol.data.materials.append(m_cyan)
            mol.parent = root

    elif rig_name == "shadow_craters":
        # Undulating lunar ridge + beveled astronaut figure + rock + golden parallel light beams
        bpy.ops.mesh.primitive_grid_add(x_subdivisions=24, y_subdivisions=16, size=4.6, location=(0, 0, -0.85))
        terr = bpy.context.active_object
        for v in terr.data.vertices:
            v.co.z += math.sin(v.co.x * 1.4) * 0.24 + math.cos(v.co.y * 1.2) * 0.12
        terr.data.materials.append(m_lunar)
        for p in terr.data.polygons:
            p.use_smooth = True
        terr.parent = root

        # Astronaut body + gold visor
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.22, depth=0.72, location=(-0.7, 0, -0.25))
        astro = bpy.context.active_object
        astro.data.materials.append(m_white)
        add_bevel(astro, 0.04, 2)
        astro.parent = root
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=14, radius=0.22, location=(-0.7, 0, 0.26))
        helm = bpy.context.active_object
        helm.data.materials.append(m_gold)
        helm.parent = root

        # Parallel glowing sunlight shafts
        for i in range(4):
            bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.025, depth=3.0, location=(-1.2 + i * 0.85, 0, 0.85))
            ray = bpy.context.active_object
            ray.rotation_euler = (0, math.radians(-32), 0)
            ray.data.materials.append(make_mat(f"Ray{i}", (1.0, 0.85, 0.25, 1.0), 0.2, 0.0, emission=1.2))
            ray.parent = root

    else:
        # Default: Beveled interlocking spur gears + steel shaft + copper coils (engineering/motor)
        w = build_gear("MainGear", 0.78, 14, 0.24, m_gold, 0.18)
        w.rotation_euler = (math.pi / 2, 0, 0)
        w.location = (-0.35, 0, 0.15)
        w.parent = root
        handles["gear1"] = w

        p = build_gear("Pinion", 0.42, 8, 0.26, m_orange, 0.10)
        p.rotation_euler = (math.pi / 2, 0, 0)
        p.location = (0.72, 0, -0.25)
        p.parent = root
        handles["gear2"] = p

        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.14, depth=2.6, location=(-0.35, 0.18, 0.15))
        sh = bpy.context.active_object
        sh.data.materials.append(m_steel)
        add_bevel(sh, 0.02, 2)
        sh.parent = root

    return handles


def apply_pose(handles, cam, u, idx):
    ang = u * math.tau
    if "root" in handles:
        handles["root"].rotation_euler = (0, 0, (u - 0.5) * 0.35 + (idx % 3) * 0.08)
    if "swing" in handles:
        handles["swing"].rotation_euler = (0, 0, math.sin(ang * 2.0) * 0.38)
    if "swing_left" in handles:
        handles["swing_left"].rotation_euler = (0, 0, math.sin(ang * 2.5) * 0.14)
    if "spin_x" in handles:
        handles["spin_x"].rotation_euler = (ang * 0.5, 0, 0)
    if "gear1" in handles:
        handles["gear1"].rotation_euler = (math.pi / 2, ang * 0.8, 0)
    if "gear2" in handles:
        handles["gear2"].rotation_euler = (math.pi / 2, -ang * 1.4, 0)

    # Smooth orbital camera
    cx = -0.6 + u * 1.2
    cy = -4.6 + math.sin(u * math.pi) * 0.35
    cz = 0.85 - u * 0.25
    cam.location = (cx, cy, cz)
    cam.rotation_euler = (Vector((0, 0, 0.05)) - Vector((cx, cy, cz))).to_track_quat("-Z", "Y").to_euler()


is_8bit = args.mode == "stills_8bit"
is_clip = args.mode == "clips_3d"

for qi, item in enumerate(queue, 1):
    rig = detect_rig(item["beat"])
    theme = item["beat"].get("theme") or "cutaway"
    print(f"[{qi}/{len(queue)}] Rendering {item['fileName']} (rig={rig}, mode={args.mode})...", flush=True)
    sc, cam = setup_scene(is_8bit, is_clip, beat_theme=theme)
    handles = build_rig_objects(rig)
    item["dest"].parent.mkdir(parents=True, exist_ok=True)

    if not is_clip:
        apply_pose(handles, cam, u=0.35, idx=item["idx"])
        sc.frame_set(1)
        sc.render.filepath = str(item["dest"])
        bpy.ops.render.render(write_still=True)
        print(f"  ✅ Saved -> {item['src']}", flush=True)
    else:
        dur = min(5.0, max(2.5, float(item["beat"].get("duration") or 4.0)))
        n_frames = int(round(dur * 24))
        tmp_dir = Path(tempfile.mkdtemp(prefix="blender_clip_"))
        try:
            for f in range(1, n_frames + 1):
                apply_pose(handles, cam, u=(f - 1) / max(1, n_frames - 1), idx=item["idx"])
                sc.frame_set(f)
                sc.render.filepath = str(tmp_dir / f"{f:04d}.png")
                bpy.ops.render.render(write_still=True)
            subprocess.run(
                [
                    "ffmpeg", "-y", "-loglevel", "error",
                    "-framerate", "24", "-i", str(tmp_dir / "%04d.png"),
                    "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p",
                    str(item["dest"]),
                ],
                check=True,
            )
            print(f"  ✅ Saved animated clip -> {item['src']} ({n_frames} frames)", flush=True)
        finally:
            shutil.rmtree(tmp_dir, ignore_errors=True)

print("✅ Blender asset generation completed!", flush=True)
