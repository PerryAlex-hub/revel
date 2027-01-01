import bpy
import numpy as np

SIZE = 1024


def pack(lows, share):
    for name, low in lows.items():
        uv = low.data.uv_layers[0]
        spots = np.empty(len(uv.data) * 2, np.float32)
        uv.data.foreach_get("uv", spots)
        places = np.empty(len(low.data.vertices) * 3, np.float32)
        low.data.vertices.foreach_get("co", places)
        corners = np.array([loop.vertex_index for loop in low.data.loops])
        spots, places = spots.reshape(-1, 3, 2), places.reshape(-1, 3)[corners].reshape(-1, 3, 3)
        a, b = spots[:, 1] - spots[:, 0], spots[:, 2] - spots[:, 0]
        flat = np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum()
        real = np.linalg.norm(np.cross(places[:, 1] - places[:, 0], places[:, 2] - places[:, 0]), axis=1).sum()
        spots *= np.sqrt(real / flat) * share[name]
        if name == "skin":
            high = places[:, :, 2].mean(axis=1) > places[:, :, 2].max() - 0.34
            spots[high] *= 1.75
        uv.data.foreach_set("uv", spots.ravel())
    bpy.ops.object.select_all(action="DESELECT")
    for low in lows.values():
        low.select_set(True)
    bpy.context.view_layer.objects.active = next(iter(lows.values()))
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(margin_method="FRACTION", margin=0.006, rotate=True, scale=True, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")


def bake(lows, highs, out):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 1
    scene.world = bpy.data.worlds.new("world")
    images = {}
    paint = bpy.data.materials.new("paint")
    paint.use_nodes = True
    nodes, links = paint.node_tree.nodes, paint.node_tree.links
    nodes.clear()
    source, glow, end = nodes.new("ShaderNodeVertexColor"), nodes.new("ShaderNodeEmission"), nodes.new("ShaderNodeOutputMaterial")
    source.layer_name = "paint"
    links.new(source.outputs[0], glow.inputs[0])
    links.new(glow.outputs[0], end.inputs[0])
    plain = bpy.data.materials.new("plain")
    plain.use_nodes = True
    for kind in ("paint", "normal", "shade"):
        images[kind] = bpy.data.images.new(kind, SIZE, SIZE, float_buffer=True, is_data=kind != "paint")
        images[kind].generated_color = {"paint": (0.1, 0.06, 0.04, 1), "normal": (0.5, 0.5, 1, 1), "shade": (1, 1, 1, 1)}[kind]
    target = bpy.data.materials.new("target")
    target.use_nodes = True
    slot = target.node_tree.nodes.new("ShaderNodeTexImage")
    target.node_tree.nodes.active = slot
    for low in lows.values():
        low.data.materials.clear()
        low.data.materials.append(target)
        low.hide_render = True
    for kind in ("paint", "normal", "shade"):
        slot.image = images[kind]
        scene.cycles.samples = 48 if kind == "shade" else 4
        for name, low in lows.items():
            for other, high in highs.items():
                high.data.materials.clear()
                high.data.materials.append(paint if kind == "paint" else plain)
                gone = other in ("sleeves", "gloves") and name not in ("sleeves", "gloves")
                high.hide_render = other != name if kind != "shade" else gone
            low.hide_render = False
            bpy.ops.object.select_all(action="DESELECT")
            highs[name].select_set(True)
            low.select_set(True)
            bpy.context.view_layer.objects.active = low
            reach = 0.004 if name in ("skin", "eyes") else 0.012
            bpy.ops.object.bake(type={"paint": "EMIT", "normal": "NORMAL", "shade": "AO"}[kind], use_selected_to_active=True, use_clear=False, margin=6, cage_extrusion=reach, max_ray_distance=reach * 2.5)
            low.hide_render = True
        print("baked", kind, flush=True)
    data = {}
    for kind, image in images.items():
        pixels = np.empty(SIZE * SIZE * 4, np.float32)
        image.pixels.foreach_get(pixels)
        data[kind] = pixels.reshape(SIZE, SIZE, 4)[::-1, :, :3]
    np.savez_compressed(out + "-maps.npz", **{k: v.astype(np.float16) for k, v in data.items()})
    from PIL import Image
    shade = np.clip(data["shade"], 0, 1)
    linear = np.clip(data["paint"] * (0.35 + 0.65 * shade), 0, 1)
    srgb = np.where(linear <= 0.0031308, linear * 12.92, 1.055 * linear ** (1 / 2.4) - 0.055)
    Image.fromarray((srgb * 255 + 0.5).astype(np.uint8)).save(out + "-paint.webp", quality=88, method=6)
    Image.fromarray((np.clip(data["normal"], 0, 1) * 255 + 0.5).astype(np.uint8)).save(out + "-folds.webp", quality=86, method=6)
