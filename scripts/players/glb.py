import json
import struct

import numpy as np

from body import BONES
from kit import NAMES, from_blender

PART = {np.dtype("int16"): 5122, np.dtype("uint16"): 5123, np.dtype("int8"): 5120, np.dtype("uint8"): 5121, np.dtype("float32"): 5126}
SPAN = 2.2


def gather(lows, kit):
    rows, corners, start = [], [], 0
    for name, low in lows.items():
        mesh = low.data
        count = len(mesh.loops)
        spot, normal = np.empty(count * 2, np.float32), np.empty(count * 3, np.float32)
        mesh.uv_layers[0].data.foreach_get("uv", spot)
        mesh.corner_normals.foreach_get("vector", normal)
        places = np.empty(len(mesh.vertices) * 3, np.float32)
        mesh.vertices.foreach_get("co", places)
        which = np.array([loop.vertex_index for loop in mesh.loops])
        place, normal = from_blender(places.reshape(-1, 3))[which], from_blender(normal.reshape(-1, 3))
        weight = np.zeros((len(mesh.vertices), len(NAMES)))
        for vertex in mesh.vertices:
            for group in vertex.groups:
                if group.group < len(NAMES):
                    weight[vertex.index, group.group] = group.weight
        weight = weight[which]
        best = np.argsort(-weight, axis=1)[:, :4]
        share = np.take_along_axis(weight, best, axis=1)
        share = np.round(share / np.maximum(share.sum(axis=1, keepdims=True), 1e-9) * 255).astype(int)
        share[:, 0] += 255 - share.sum(axis=1)
        best[share == 0] = 0
        table = np.zeros(count, dtype=[("place", "<i2", 4), ("normal", "i1", 4), ("spot", "<u2", 2), ("joint", "u1", 4), ("weight", "u1", 4), ("kit", "u1", 4)])
        table["place"][:, :3] = np.round(place / SPAN * 32767)
        table["normal"][:, :3] = np.round(normal * 127)
        uv = spot.reshape(-1, 2)
        table["spot"] = np.round(np.clip(np.column_stack([uv[:, 0], 1 - uv[:, 1]]), 0, 1) * 65535)
        table["joint"], table["weight"] = best, share
        table["kit"][:, 0] = kit[name]
        unique, index = np.unique(table, return_inverse=True)
        rows.append(unique)
        corners.append(index + start)
        start += len(unique)
    return np.concatenate(rows), np.concatenate(corners).astype(np.uint16)


def write_glb(path, lows, kit, body, extra):
    blob, views, accessors = b"", [], []

    def add(array, shape, target=None, normalised=False, bounds=False):
        nonlocal blob
        blob += b"\0" * (-len(blob) % 4)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": array.nbytes, **({"target": target} if target else {}), **({"byteStride": array.strides[0]} if target == 34962 else {})})
        wide = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}[shape]
        flat = array.reshape(len(array), -1)
        accessors.append({"bufferView": len(views) - 1, "componentType": PART[array.dtype], "count": len(flat), "type": shape, **({"normalized": True} if normalised else {}), **({"min": flat[:, :wide].min(axis=0).tolist(), "max": flat[:, :wide].max(axis=0).tolist()} if bounds else {})})
        blob += array.tobytes()
        return len(accessors) - 1

    meshes, nodes = [], []
    for name, mine in (("player", {k: v for k, v in lows.items() if k not in extra}), ("keeper", {k: v for k, v in lows.items() if k in extra})):
        table, index = gather(mine, kit)
        put = lambda field, shape, **more: add(np.ascontiguousarray(table[field]), shape, 34962, **more)
        meshes.append({"name": name, "primitives": [{"attributes": {
            "POSITION": put("place", "VEC3", normalised=True, bounds=True), "NORMAL": put("normal", "VEC3", normalised=True), "TEXCOORD_0": put("spot", "VEC2", normalised=True),
            "JOINTS_0": put("joint", "VEC4"), "WEIGHTS_0": put("weight", "VEC4", normalised=True), "_KIT": put("kit", "SCALAR")}, "indices": add(index, "SCALAR", 34963)}]})
        print(name, len(table), "vertices", len(index) // 3, "triangles")
    for i, name in enumerate(NAMES):
        parent = BONES[name]
        at = body.heads[name] - (body.heads[parent] if parent else 0)
        children = [NAMES.index(other) for other in NAMES if BONES[other] == name]
        nodes.append({"name": name, "translation": [round(float(x), 5) for x in at], **({"children": children} if children else {})})
    back = np.tile(np.eye(4, dtype=np.float32), (len(NAMES), 1, 1))
    for i, name in enumerate(NAMES):
        back[i, :3, :3] *= SPAN
        back[i, :3, 3] = -body.heads[name]
    inverse = add(np.ascontiguousarray(back.transpose(0, 2, 1)), "MAT4")
    scene = [0]
    for i, mesh in enumerate(meshes):
        nodes.append({"name": mesh["name"], "mesh": i, "skin": 0})
        scene.append(len(nodes) - 1)
    text = json.dumps({"asset": {"version": "2.0"}, "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"], "scene": 0, "scenes": [{"nodes": scene}], "nodes": nodes, "meshes": meshes,
        "skins": [{"joints": list(range(len(NAMES))), "inverseBindMatrices": inverse}], "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(blob)}]}, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    blob += b"\0" * (-len(blob) % 4)
    with open(path, "wb") as file:
        file.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(blob), b"BIN\0") + blob)
