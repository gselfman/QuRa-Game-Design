#!/usr/bin/env python3
"""Blender-only, offline importer for an externally reconstructed, owned GLB.

No image-to-3D generation, autorigging, texture fabrication or service calls.
Run with Blender --background --python tools/prepare_ai_hen.py -- --help.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import struct
import sys
import time

import bpy
from mathutils import Matrix, Vector


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--asset-id", default="qura-hen-candidate")
    parser.add_argument("--front-axis", choices=["+X", "-X", "+Z", "-Z"], required=True,
                        help="Front direction in the input GLB's Y-up coordinates; output front is -Z.")
    parser.add_argument("--height", type=float, default=1.55)
    parser.add_argument("--lod-budgets", type=int, nargs=2, default=[40000, 12000], metavar=("HIGH", "LOW"))
    parser.add_argument("--resolution", type=int, default=640)
    parser.add_argument("--fixture", action="store_true", help="Technical fixture only; not a hen candidate.")
    parser.add_argument("--provenance", type=Path, help="Optional source/license/generator evidence JSON; preserved verbatim.")
    parser.add_argument("--skip-renders", action="store_true")
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    args = parser.parse_args(argv)
    if not args.input.is_file() or args.input.suffix.lower() != ".glb":
        parser.error("--input must be an existing .glb")
    if args.height <= 0 or min(args.lod_budgets) < 100 or args.resolution < 128:
        parser.error("Height must be positive, triangle budgets >=100, resolution >=128")
    return args


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def model_objects():
    return [obj for obj in bpy.context.scene.objects if not obj.get("qura_studio")]


def world_bounds(objects):
    graph = bpy.context.evaluated_depsgraph_get()
    points = []
    for obj in objects:
        if obj.type != "MESH":
            continue
        evaluated = obj.evaluated_get(graph)
        points.extend(evaluated.matrix_world @ Vector(corner) for corner in evaluated.bound_box)
    if not points:
        raise ValueError("GLB contains no mesh geometry")
    return ([min(p[axis] for p in points) for axis in range(3)],
            [max(p[axis] for p in points) for axis in range(3)])


def metrics(objects):
    graph = bpy.context.evaluated_depsgraph_get()
    meshes = []
    for obj in objects:
        if obj.type != "MESH":
            continue
        evaluated = obj.evaluated_get(graph)
        mesh = evaluated.to_mesh()
        mesh.calc_loop_triangles()
        meshes.append({"name": obj.name, "vertices": len(mesh.vertices), "triangles": len(mesh.loop_triangles),
                       "materials": len(obj.data.materials), "uv_layers": len(mesh.uv_layers),
                       "skin_groups": len(obj.vertex_groups), "morph_keys": len(obj.data.shape_keys.key_blocks) if obj.data.shape_keys else 0})
        evaluated.to_mesh_clear()
    lo, hi = world_bounds(objects)
    return {"vertices": sum(x["vertices"] for x in meshes), "triangles": sum(x["triangles"] for x in meshes),
            "mesh_count": len(meshes), "meshes": meshes, "bounds_blender_z_up": {"min": lo, "max": hi},
            "height_m": hi[2] - lo[2], "floor_z_m": lo[2],
            "armatures": [obj.name for obj in objects if obj.type == "ARMATURE"],
            "actions": sorted(action.name for action in bpy.data.actions)}


def glb_summary(path):
    raw = path.read_bytes()
    magic, version, declared_size = struct.unpack_from("<4sII", raw)
    if magic != b"glTF" or version != 2 or declared_size != len(raw):
        raise ValueError("Export is not a valid glTF 2.0 binary envelope")
    offset, document = 12, None
    while offset < len(raw):
        size, kind = struct.unpack_from("<II", raw, offset)
        if kind == 0x4E4F534A:
            document = json.loads(raw[offset + 8:offset + 8 + size])
        offset += 8 + size
    if document is None:
        raise ValueError("Missing GLB JSON")
    primitives = [p for mesh in document.get("meshes", []) for p in mesh["primitives"]]
    accessors = document.get("accessors", [])
    return {"path": path.name, "bytes": len(raw), "sha256": sha256(path),
            "vertices": sum(accessors[p["attributes"]["POSITION"]]["count"] for p in primitives),
            "triangles": sum(accessors[p["indices"]]["count"] // 3 for p in primitives if p.get("mode", 4) == 4 and "indices" in p),
            "primitive_count": len(primitives), "skins": len(document.get("skins", [])),
            "animations": [a.get("name", "unnamed") for a in document.get("animations", [])],
            "textures": [{"name": image.get("name"), "mime_type": image.get("mimeType"),
                          "embedded": "bufferView" in image, "uri": image.get("uri")} for image in document.get("images", [])],
            "pbr_materials": [{"name": m.get("name"), "pbr": m.get("pbrMetallicRoughness"),
                               "normal": m.get("normalTexture"), "occlusion": m.get("occlusionTexture"),
                               "extensions": m.get("extensions")} for m in document.get("materials", [])]}


def export_model(path):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in model_objects():
        obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True,
                              export_yup=True, export_materials="EXPORT", export_texcoords=True,
                              export_normals=True, export_animations=True, export_skins=True,
                              export_morph=True, export_apply=False)
    return glb_summary(path)


def normalize(args):
    # glTF +Y up imports as Blender +Z up; glTF -Z front is Blender +Y.
    source_front = {"+X": Vector((1, 0, 0)), "-X": Vector((-1, 0, 0)),
                    "+Z": Vector((0, -1, 0)), "-Z": Vector((0, 1, 0))}[args.front_axis]
    yaw = math.pi / 2 - math.atan2(source_front.y, source_front.x)
    imported = list(bpy.context.scene.objects)
    roots = [obj for obj in imported if obj.parent is None]
    wrapper = bpy.data.objects.new(args.asset_id + "-feet-origin", None)
    bpy.context.scene.collection.objects.link(wrapper)
    for obj in roots:
        transform = obj.matrix_world.copy()
        obj.parent = wrapper
        obj.matrix_world = transform
    wrapper.matrix_world = Matrix.Rotation(yaw, 4, "Z")
    bpy.context.view_layer.update()
    lo, hi = world_bounds(imported)
    if hi[2] - lo[2] <= 0.00001:
        raise ValueError("Degenerate model height")
    scale = args.height / (hi[2] - lo[2])
    wrapper.matrix_world = Matrix.Scale(scale, 4) @ wrapper.matrix_world
    bpy.context.view_layer.update()
    lo, hi = world_bounds(imported)
    wrapper.location = Vector((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))
    wrapper["qura_source_kind"] = "technical-fixture" if args.fixture else "external-reconstruction-unreviewed"
    wrapper["qura_front_gltf"] = "-Z"
    wrapper["qura_visual_approval"] = False
    bpy.context.view_layer.update()
    return {"input_front_gltf": args.front_axis, "output_front_gltf": "-Z", "output_up_gltf": "+Y",
            "yaw_blender_z_degrees": math.degrees(yaw), "uniform_scale": scale,
            "root_translation_blender": list(wrapper.location)}


def decimate(budget):
    before = metrics(model_objects())
    if before["triangles"] <= budget:
        return {"changed": False, "reason": "Source already below budget", "budget_triangles": budget}
    morphs = [x.name for x in model_objects() if x.type == "MESH" and x.data.shape_keys]
    if morphs:
        raise ValueError("LOD reduction of morph targets is deliberately blocked, to avoid silently deleting them: " + ", ".join(morphs))
    ratio = max(0.0001, budget / before["triangles"] * 0.97)
    for obj in model_objects():
        if obj.type != "MESH" or len(obj.data.polygons) < 6:
            continue
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        modifier = obj.modifiers.new("QURA-UV-preserving-collapse", "DECIMATE")
        modifier.decimate_type = "COLLAPSE"
        modifier.ratio = ratio
        modifier.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=modifier.name)
        obj.select_set(False)
    after = metrics(model_objects())
    if after["triangles"] > budget:
        raise ValueError(f"LOD exceeds budget ({after['triangles']} > {budget}); inspect segmented source topology")
    return {"changed": True, "budget_triangles": budget, "ratio": ratio,
            "input_triangles": before["triangles"], "output_triangles": after["triangles"],
            "warning": "Automatic collapse needs visual review of feather edges, UV seams, eyes and skin weights."}


def studio_renders(args, variant):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x = args.resolution
    scene.render.resolution_y = args.resolution
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    if scene.world is None:
        scene.world = bpy.data.worlds.new("QA-neutral-world")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.25, 0.25, 0.25, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.5
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.003))
    floor = bpy.context.object
    floor["qura_studio"] = True
    mat = bpy.data.materials.new("QA-neutral-gray-floor")
    mat.diffuse_color = (0.26, 0.26, 0.26, 1)
    floor.data.materials.append(mat)
    height = args.height
    target = Vector((0, 0, height * 0.51))
    for name, pos, power, size in [("key", (2.5, 3.5, 4.5), 450, 3.2),
                                    ("fill", (-3, 1, 2.5), 220, 3), ("rim", (0, -3, 3.6), 300, 2.5)]:
        light = bpy.data.lights.new("QA-" + name, "AREA")
        light.energy, light.shape, light.size = power, "DISK", size
        obj = bpy.data.objects.new(light.name, light)
        scene.collection.objects.link(obj)
        obj["qura_studio"] = True
        obj.location = Vector(pos) * height / 1.55
        obj.rotation_euler = (target - obj.location).to_track_quat("-Z", "Y").to_euler()
    camera_data = bpy.data.cameras.new("QA-neutral-camera")
    camera = bpy.data.objects.new(camera_data.name, camera_data)
    scene.collection.objects.link(camera)
    camera["qura_studio"] = True
    camera_data.type = "ORTHO"
    lo, hi = world_bounds(model_objects())
    camera_data.ortho_scale = max(height * 1.32, (hi[0] - lo[0]) * 1.4, (hi[1] - lo[1]) * 1.4)
    scene.camera = camera
    captures = []
    for name, xyz in [("front", (0, 4, 0.85)), ("three-quarter", (3, 4, 1.05)),
                      ("side", (4, 0, 0.85)), ("back", (0, -4, 0.85))]:
        camera.location = Vector(xyz) * height / 1.55
        camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
        path = args.output / "renders" / (variant + "-" + name + ".png")
        path.parent.mkdir(parents=True, exist_ok=True)
        scene.render.filepath = str(path)
        bpy.ops.render.render(write_still=True)
        captures.append({"view": name, "path": str(path.relative_to(args.output)), "bytes": path.stat().st_size})
    return captures


def main():
    args = arguments()
    args.input, args.output = args.input.resolve(), args.output.resolve()
    args.output.mkdir(parents=True, exist_ok=True)
    manifest_path = args.output / "manifest.json"
    if manifest_path.exists():
        raise FileExistsError("Output already contains manifest.json; choose a fresh review directory")
    started = time.monotonic()
    manifest = {"schema": "qura-external-hen-preparation-v1", "blender": bpy.app.version_string,
                "asset_id": args.asset_id, "fixture_only": args.fixture, "input": {"path": str(args.input), "sha256": sha256(args.input)},
                "generation_performed": False, "services_called": [], "payment_attempts": 0,
                "visual_acceptance": "technical-fixture-only" if args.fixture else "awaiting-human-and-in-game-review",
                "limitations": ["No reconstructed hen is created by this tool.",
                                "Rigging, feather motion, anatomy, resemblance and animation quality remain unverified until a real candidate GLB exists.",
                                "Triangle budgets and successful export do not prove acceptable silhouettes, UVs or deformation.",
                                "Front alignment depends on the supplied --front-axis argument.",
                                "Normalization places the lowest geometry on the floor; verify actual foot contact when hats, bags or tails extend lower than feet."]}
    if args.provenance:
        manifest["provenance"] = json.loads(args.provenance.read_text())
    else:
        manifest["provenance"] = {"status": "unverified", "license": "Must be supplied before release"}
    try:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        # Keep the headless preparation isolated; do not generate home-directory thumbnails.
        bpy.context.preferences.filepaths.file_preview_type = "NONE"
        bpy.ops.import_scene.gltf(filepath=str(args.input))
        # Imported cameras/lights are not part of the asset and cannot alter the QA lighting.
        for obj in list(bpy.context.scene.objects):
            if obj.type in {"CAMERA", "LIGHT"}:
                bpy.data.objects.remove(obj, do_unlink=True)
        manifest["input_metrics"] = metrics(model_objects())
        manifest["normalization"] = normalize(args)
        manifest["textures"] = [{"name": image.name, "dimensions": list(image.size), "channels": image.channels,
                                  "packed": bool(image.packed_file), "colorspace": image.colorspace_settings.name,
                                  "filepath": image.filepath} for image in bpy.data.images if image.type != "RENDER_RESULT"]
        # GLB keeps the imported PBR textures and materials; no repainting or new appearance is introduced.
        master_blend = args.output / "normalized-master.blend"
        bpy.ops.wm.save_as_mainfile(filepath=str(master_blend))
        manifest["variants"] = []
        variants = [("master", None)] + [("lod" + str(budget // 1000) + "k", budget) for budget in args.lod_budgets]
        for variant, budget in variants:
            bpy.ops.wm.open_mainfile(filepath=str(master_blend))
            reduction = decimate(budget) if budget else {"changed": False}
            record = {"name": variant, "reduction": reduction, "metrics": metrics(model_objects())}
            record["glb"] = export_model(args.output / (args.asset_id + "-" + variant + ".glb"))
            if abs(record["metrics"]["height_m"] - args.height) > 0.015 or abs(record["metrics"]["floor_z_m"]) > 0.015:
                raise ValueError("Normalization drift exceeded 1.5 cm after LOD")
            record["renders"] = [] if args.skip_renders else studio_renders(args, variant)
            manifest["variants"].append(record)
        manifest["technical_preparation_passed"] = True
    except Exception as error:
        manifest["technical_preparation_passed"] = False
        manifest["error"] = str(error)
        raise
    finally:
        manifest["elapsed_seconds"] = round(time.monotonic() - started, 3)
        manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False))
        print("QURA_PREPARE_MANIFEST=" + str(manifest_path))


if __name__ == "__main__":
    main()
