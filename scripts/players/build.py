import os
import sys
from copy import copy

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from body import BONES, Body
from glb import write_glb
from kit import NAMES, Piece, drape, from_blender, make, smooth, to_blender
from paint import near, noise, paint_boot, paint_eye, paint_skin

PEOPLE = {
    "ade": {"tone": (0.2, 0.098, 0.054), "tall": 1.84, "hair": 0.007, "beard": 0.35, "targets": {
        "macrodetails/african-male-young": 1, "macrodetails/universal-male-young-maxmuscle-averageweight": 0.2, "macrodetails/universal-male-young-averagemuscle-averageweight": 0.8,
        "macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions": 0.35, "torso/torso-scale-horiz-decr": 0.4, "head/head-oval": 0.4}},
    "tobi": {"tone": (0.27, 0.135, 0.075), "tall": 1.8, "hair": 0.026, "beard": 0.9, "targets": {
        "macrodetails/african-male-young": 0.75, "macrodetails/caucasian-male-young": 0.25, "macrodetails/universal-male-young-maxmuscle-averageweight": 0.05, "macrodetails/universal-male-young-averagemuscle-averageweight": 0.95,
        "macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions": 0.35, "torso/torso-scale-horiz-decr": 0.5, "head/head-rectangular": 0.5}},
}
KIT = {"skin": 0, "eyes": 7, "shirt": 1, "sleeves": 1, "shorts": 2, "socks": 3, "boots": 4, "gloves": 5}
TRIANGLES = {"skin": 5600, "gloves": 1500, "boots": 900}
SHARE = {"skin": 1.0, "eyes": 1.2, "shirt": 0.95, "sleeves": 0.6, "shorts": 0.7, "socks": 0.5, "boots": 0.8, "gloves": 0.8}


def subdivided(piece, levels):
    made = make(piece)
    made.modifiers.new("fine", "SUBSURF").levels = levels
    mesh = bpy.data.meshes.new_from_object(made.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(made)
    out = bpy.data.objects.new(piece.name + "-fine", mesh)
    bpy.context.collection.objects.link(out)
    return out


def points(made):
    out = np.empty(len(made.data.vertices) * 3, np.float32)
    made.data.vertices.foreach_get("co", out)
    return from_blender(out.reshape(-1, 3)).astype(float)


def move(made, verts):
    made.data.vertices.foreach_set("co", to_blender(verts).astype(np.float32).ravel())
    made.data.update()
    made.data.shade_smooth()


def dye(made, colours):
    layer = made.data.color_attributes.new("paint", "FLOAT_COLOR", "POINT")
    layer.data.foreach_set("color", np.concatenate([colours, np.ones((len(colours), 1))], axis=1).astype(np.float32).ravel())


def soften(piece, rounds, keep=()):
    links = [set() for _ in piece.verts]
    for f in piece.faces:
        for a, b in zip(f, f[1:] + f[:1]):
            links[a].add(b)
            links[b].add(a)
    still = set(keep)
    for _ in range(rounds):
        piece.verts = np.array([v if i in still else v * 0.5 + piece.verts[list(links[i])].mean(axis=0) * 0.5 for i, v in enumerate(piece.verts)])


def high_shape(made, verts):
    shape = Piece.__new__(Piece)
    shape.verts, shape.faces = verts, [list(p.vertices) for p in made.data.polygons]
    return shape


def hidden(body, piece):
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons(body.verts.tolist(), [[c[0] for c in f] for f in body.groups["body"] + body.groups["helper-l-eye"] + body.groups["helper-r-eye"]])
    next_random = np.random.default_rng(1)
    ways = next_random.normal(size=(40, 3))
    ways /= np.linalg.norm(ways, axis=1, keepdims=True)
    out = []
    for f in piece.faces:
        a, b, c = (piece.verts[f[i]] for i in range(3))
        face = np.cross(b - a, c - a)
        face /= max(np.linalg.norm(face), 1e-12)
        centre = piece.verts[f].mean(axis=0) + face * 0.0008
        out.append(all(tree.ray_cast(Vector(centre), Vector(way), 0.5)[0] is not None for way in ways if way @ face > 0.05))
    return np.array(out)


def main(person, data, out, cache):
    look = PEOPLE[person]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    body = Body(data, look["targets"])
    size = look["tall"] / body.verts[np.unique([c[0] for f in body.groups["body"] for c in f])][:, 1].max()
    body.verts *= size
    body.crown = body.crown * size
    body.heads = {name: at * size for name, at in body.heads.items()}
    at = body.heads
    collider = make(Piece("collider", body, "body"))

    def along(centre, upper, lower):
        side = "L" if centre[0] > 0 else "R"
        a, b = at[upper + side], at[lower + side]
        return float((centre - a) @ (b - a) / ((b - a) @ (b - a)))

    in_arm = lambda c: c[1] > at["thighL"][1] * 0.8 and abs(c[0]) > at["armL"][0] * 0.95 + max(0, at["armL"][1] - c[1]) * 0.35
    waist, hem, knee = at["spine"][1], at["thighL"][1] - 0.035, at["shinL"][1]
    collar = at["neck"][1] + 0.012

    shorts = Piece("shorts", body, "helper-tights", lambda c: knee + 0.1 < c[1] < waist and not in_arm(c))
    low = smooth(waist - 0.05, knee + 0.1, shorts.verts[:, 1])
    soften(shorts, 4, [i for loop in shorts.rims() for i in loop])
    shorts.verts = shorts.verts + shorts.normals() * (0.007 + 0.032 * low)[:, None]

    shirt = Piece("shirt", body, "helper-tights", lambda c: c[1] > hem and c[1] < collar + 0.03 and not (in_arm(c) and along(c, "arm", "fore") > 0.62))
    top = [i for i, v in enumerate(shirt.verts) if v[1] > waist + 0.06]
    soften(shirt, 14, top + [i for loop in shirt.rims() for i in loop])
    normals, v = shirt.normals(), shirt.verts
    arm = np.array([along(c, "arm", "fore") if in_arm(c) else 0 for c in v])
    shirt.verts = v + normals * (0.006 + 0.026 * smooth(collar, collar - 0.28, v[:, 1]) + 0.01 * smooth(0.1, 0.5, arm))[:, None]
    shirt.verts[:, 1] -= 0.075 * smooth(waist + 0.02, hem, v[:, 1]) * (arm == 0)
    for loop in shirt.rims():
        ring = shirt.verts[loop]
        if ring[:, 1].mean() < waist:
            shirt.verts[loop, 1] = hem - 0.07
            shirt.verts[loop] *= [1.03, 1, 1.1]
        side = "L" if ring[:, 0].mean() > 0 else "R"
        if abs(ring[:, 0].mean()) > 0.1:
            way = at["fore" + side] - at["arm" + side]
            shirt.verts[loop] += np.outer([0.6 - along(v, "arm", "fore") for v in ring], way)
        elif ring[:, 1].mean() > collar - 0.05:
            shirt.verts[loop, 1] = collar + 0.006 - 0.022 * smooth(-0.02, 0.1, ring[:, 2])

    sleeves = Piece("sleeves", body, "helper-tights", lambda c: in_arm(c) and along(c, "arm", "fore") > 0.5)
    sleeves.verts = sleeves.verts + sleeves.normals() * 0.007

    store = f"{cache}/{person}.npz"
    if os.path.exists(store):
        fine = dict(np.load(store))
    else:
        fine = {"shorts": drape(shorts, collider, smooth(waist - 0.07, waist - 0.03, shorts.verts[:, 1]), frames=30)}
        under = subdivided(shorts, 2)
        move(under, fine["shorts"])
        under.modifiers.new("hit", "COLLISION")
        under.collision.thickness_outer = 0.006
        fine["shirt"] = drape(shirt, collider, smooth(collar - 0.07, collar - 0.02, shirt.verts[:, 1]) * (np.abs(shirt.verts[:, 0]) < 0.17), frames=40)
        bpy.data.objects.remove(under)
        ends = {i for loop in sleeves.rims() for i in loop}
        fine["sleeves"] = drape(sleeves, collider, [float(i in ends) for i in range(len(sleeves.verts))], frames=22, fold=0.1)
        np.savez(store, **fine)

    socks = Piece("socks", body, "helper-tights", lambda c: 0.07 < c[1] < knee - 0.045 and not in_arm(c))
    socks.verts = socks.verts + socks.normals() * (0.0015 + 0.003 * smooth(0.1, 0.15, socks.verts[:, 1]) + 0.003 * smooth(knee - 0.075, knee - 0.06, socks.verts[:, 1]))[:, None]
    for loop in socks.rims():
        if socks.verts[loop, 1].mean() > 0.2:
            socks.verts[loop, 1] = knee - 0.05
    boots = Piece("boots", body, "helper-tights", lambda c: c[1] < 0.115 and not in_arm(c))
    soften(boots, 2)
    boots.verts = boots.verts + boots.normals() * 0.0085
    boots.verts[:, 1] = np.maximum(boots.verts[:, 1], 0)

    hand = lambda c: in_arm(c) and along(c, "fore", "hand") > 0.82
    gloves = Piece("gloves", body, "body", hand)
    soften(gloves, 3)
    cuff = np.array([along(c, "fore", "hand") for c in gloves.verts])
    gloves.verts = gloves.verts + gloves.normals() * (0.0075 + 0.004 * (1 - smooth(0.84, 0.98, cuff)))[:, None]

    def bare(c):
        if in_arm(c):
            return along(c, "arm", "fore") > 0.42
        return c[1] > collar - 0.045 or knee - 0.07 < c[1] < knee + 0.2

    skin = Piece("skin", body, "body", bare)
    middle = np.array([skin.verts[f].mean(axis=0) for f in skin.faces])
    keep = ~(hidden(body, skin) & (middle[:, 1] > collar + 0.05) & (near(body, "mouth/mouth-lowerlip-volume-incr", middle, 0.016) < 0.3))
    skin.faces = [f for f, k in zip(skin.faces, keep) if k]
    skin.uvs = [f for f, k in zip(skin.uvs, keep) if k]

    eye = {side: body.verts[np.unique([c[0] for f in body.groups[f"helper-{side.lower()}-eye"] for c in f])] for side in "LR"}
    eyes = Piece("eyes", body, "helper-l-eye")
    other = Piece("eyes", body, "helper-r-eye")
    count = len(eyes.verts)
    eyes.verts, eyes.weights = np.concatenate([eyes.verts, other.verts]), np.concatenate([eyes.weights, other.weights])
    eyes.faces += [[i + count for i in f] for f in other.faces]
    eyes.uvs += other.uvs
    eyes.weights[:] = np.eye(len(NAMES))[NAMES.index("head")]
    centres = {side: v.mean(axis=0) for side, v in eye.items()}

    colour, scalp = paint_skin(body, skin, look, centres)
    bare_skin = copy(skin)
    top = smooth(centres["L"][1] - 0.01, centres["L"][1] + 0.085, skin.verts[:, 1])
    skin.verts = skin.verts + skin.normals() * (scalp * (0.0015 + look["hair"] * top))[:, None]
    pieces = {p.name: p for p in (skin, eyes, shirt, shorts, socks, boots, sleeves, gloves)}
    highs, lows = {}, {}
    for name, piece in pieces.items():
        high = highs[name] = subdivided(piece, 2 if name not in ("eyes",) else 2)
        if name in fine:
            move(high, fine[name])
        v = points(high)
        fleck = noise(v * 55) * 0.5 + noise(v * 160) * 0.5
        if name == "skin":
            ghost = subdivided(bare_skin, 2)
            flat = points(ghost)
            bpy.data.objects.remove(ghost)
            painted, crown = paint_skin(body, skin, look, centres, flat)
            curl = noise(flat * 230) * 0.6 + noise(flat * 470) * 0.4
            move(high, v + high_shape(high, v).normals() * (crown * curl * min(0.006, 0.0018 + look["hair"] * 0.17))[:, None])
            dye(high, painted * (1 - 0.55 * crown * smooth(0.3, -0.5, curl))[:, None])
        elif name == "eyes":
            dye(high, paint_eye(v, centres))
        elif name == "boots":
            dye(high, paint_boot(v, high_shape(high, v).normals(), at["footL"], at["toeL"]) * (1 + 0.1 * fleck)[:, None])
        elif name == "gloves":
            dye(high, np.repeat((0.86 + 0.1 * fleck)[:, None], 3, axis=1))
        else:
            weave = noise(v * np.array([420, 140, 420])) * 0.04
            dye(high, np.repeat((0.9 + weave)[:, None], 3, axis=1))

        if name in fine:
            piece.verts = fine[name][: len(piece.verts)]
        if name == "shorts":
            shown = [i for i, f in enumerate(piece.faces) if piece.verts[f][:, 1].min() < hem - 0.055]
            piece.faces, piece.uvs = [piece.faces[i] for i in shown], [piece.uvs[i] for i in shown]
        low = make(piece)
        for i, bone in enumerate(NAMES):
            group = low.vertex_groups.new(name=bone)
            for j in np.nonzero(piece.weights[:, i] > 0.004)[0]:
                group.add([int(j)], float(piece.weights[j, i]), "REPLACE")
        bpy.context.view_layer.objects.active = low
        if name in TRIANGLES:
            now = sum(len(f) - 2 for f in piece.faces)
            if name == "skin":
                face = low.vertex_groups.new(name="face")
                for j in np.nonzero(piece.verts[:, 1] > collar + 0.06)[0]:
                    front = smooth(-0.03, 0.05, piece.verts[j, 2] - at["head"][2])
                    face.add([int(j)], float(0.35 + 0.65 * front), "REPLACE")
            cut = low.modifiers.new("fewer", "DECIMATE")
            cut.ratio = min(1, TRIANGLES[name] / now)
            if name == "skin":
                cut.vertex_group = "face"
                cut.invert_vertex_group = True
                cut.vertex_group_factor = 1.2
            with bpy.context.temp_override(object=low, active_object=low):
                bpy.ops.object.modifier_apply(modifier="fewer")
        cut = low.modifiers.new("triangles", "TRIANGULATE")
        with bpy.context.temp_override(object=low, active_object=low):
            bpy.ops.object.modifier_apply(modifier="triangles")
        low.data.shade_smooth()
        lows[name] = low
        print(name, len(low.data.vertices), len(low.data.polygons), flush=True)

    bpy.data.objects.remove(collider)
    from bake import bake, pack
    pack(lows, SHARE)
    bake(lows, highs, f"{out}/{person}")
    write_glb(f"{out}/{person}.glb", lows, KIT, body, ["sleeves", "gloves"])


if __name__ == "__main__":
    main(*sys.argv[1:])
