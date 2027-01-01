import numpy as np

from kit import smooth


def noise(points, seed=7):
    grid = np.random.default_rng(seed).uniform(-1, 1, (32, 32, 32))
    low = np.floor(points).astype(int)
    part = points - low
    part = part * part * (3 - 2 * part)
    out = np.zeros(len(points))
    for corner in range(8):
        step = np.array([corner & 1, corner >> 1 & 1, corner >> 2 & 1])
        share = np.prod(np.where(step, part, 1 - part), axis=1)
        x, y, z = ((low + step) % 32).T
        out += share * grid[x, y, z]
    return out


def near(body, name, places, width, least=0.3, full=0.15):
    from mathutils.kdtree import KDTree
    moved = {}
    for line in open(f"{body.data}/targets/{name}.target"):
        if line[0] in "0123456789":
            i, *way = line.split()
            moved[int(i)] = np.linalg.norm([float(x) for x in way])
    most = max(moved.values())
    strong = [(i, far / most) for i, far in moved.items() if far > most * least]
    tree = KDTree(len(strong))
    for k, (i, _) in enumerate(strong):
        tree.insert(body.verts[i], k)
    tree.balance()
    return np.array([smooth(width, width * full, tree.find(p)[2]) for p in places])


def paint_skin(body, skin, look, eyes, verts=None):
    v = skin.verts if verts is None else verts
    out = np.tile(np.array(look["tone"]), (len(v), 1))
    blotch = noise(v * 38) * 0.5 + noise(v * 95) * 0.3 + noise(v * 260) * 0.3
    out *= (1 + 0.13 * blotch)[:, None]
    head = v[:, 1] > body.heads["neck"][1] + 0.02
    eye = (eyes["L"] + eyes["R"] * [-1, 1, 1]) / 2
    x, y, z = np.abs(v[:, 0]), v[:, 1] - eye[1], v[:, 2] - eye[2]
    fuzz = noise(v * 300)

    def blend(mask, colour):
        mask = np.clip(mask, 0, 1)[:, None]
        out[:] = out * (1 - mask) + np.asarray(colour) * mask

    centre = body.heads["head"][2] + 0.02
    turn = np.arctan2(x, v[:, 2] - centre)
    line = np.interp(turn, [0, 0.45, 0.8, 1.05, 1.25, 1.5, 1.75, 2.2, 2.7, 3.15], [0.07, 0.072, 0.066, 0.035, 0.0, -0.005, 0.0, -0.045, -0.062, -0.062])
    ear = near(body, "ears/l-ear-scale-incr", v, 0.02, 0.45, 0.6) if head.any() else np.zeros(len(v))
    ear = np.maximum(ear, near(body, "ears/r-ear-scale-incr", v, 0.02, 0.45, 0.6))
    scalp = smooth(-0.006, 0.01, y - line + fuzz * 0.003) * head * (1 - ear)

    tone = np.array(look["tone"])
    red = tone * [1.25, 0.95, 0.95] + [0.03, 0.006, 0.006]
    for part, full in (("lowerlip", 0.8), ("upperlip", 0.65)):
        mask = near(body, f"mouth/mouth-{part}-volume-incr", v, 0.0045) * head * full
        blend(mask, red if part == "lowerlip" else red * 0.72)
    beard = smooth(-0.045, -0.085, y - 0.02 * smooth(0.03, 0.065, x)) * smooth(-0.07, -0.01, z + 0.02) * head * smooth(-0.15, -0.12, y)
    lips = np.maximum(near(body, "mouth/mouth-lowerlip-volume-incr", v, 0.006), near(body, "mouth/mouth-upperlip-volume-incr", v, 0.005))
    blend(beard * (1 - lips) * look["beard"] * (0.6 + 0.4 * smooth(-0.3, 0.5, noise(v * 620))), [0.02, 0.014, 0.011])
    u = (x - eye[0]) / 0.03
    arch = 0.0235 + 0.0035 * np.cos((u - 0.15) * 1.6) - 0.004 * np.maximum(0, u - 0.3)
    brow = smooth(0.0062, 0.003, np.abs(y - arch) + 0.0016 * np.maximum(0, u)) * smooth(-0.72, -0.45, u) * smooth(1.0, 0.7, u) * (z > -0.035)
    blend(brow * (0.75 + 0.25 * fuzz), [0.014, 0.01, 0.008])
    lash = smooth(0.0165, 0.0135, np.hypot((x - eye[0]) * 0.92, y * 1.5)) * (z > -0.02)
    blend(lash * 0.45, tone * 0.25)
    blend(scalp * 0.92, [0.017, 0.012, 0.01])
    hand = body.heads["handL"]
    if (~head).any():
        reach = smooth(0.0, 0.05, (np.column_stack([x, v[:, 1], v[:, 2]]) - hand) @ (hand - body.heads["foreL"]) / np.linalg.norm(hand - body.heads["foreL"]))
        blend(reach * 0.12 * (~head), tone * 0.6)
    return np.clip(out, 0, 1), scalp


def paint_eye(v, eyes):
    out = np.zeros((len(v), 3))
    for side, centre in eyes.items():
        mine = np.sign(v[:, 0]) == np.sign(centre[0])
        way = v[mine] - centre
        way /= np.linalg.norm(way, axis=1, keepdims=True)
        off = np.degrees(np.arccos(np.clip(way @ np.array([0, 0.0, 1]), -1, 1)))
        white = np.array([0.74, 0.69, 0.65])
        iris = np.array([0.06, 0.025, 0.012]) * (1 + 0.5 * noise(way * 14))[:, None]
        m = smooth(29, 25, off)[:, None]
        p = smooth(12, 10, off)[:, None]
        out[mine] = (white * (1 - m) + iris * m) * (1 - p) + 0.002 * p
    return out


def paint_boot(v, normals, ankle, toe):
    out = np.tile([0.8, 0.8, 0.8], (len(v), 1))
    x = np.abs(v[:, 0]) - (ankle[0] + toe[0]) / 2
    along = (v[:, 2] - ankle[2]) / (toe[2] - ankle[2])
    stripes = np.zeros(len(v))
    for i in range(3):
        stripes = np.maximum(stripes, smooth(0.0052, 0.0036, np.abs(v[:, 2] - ankle[2] - 0.05 - i * 0.021 - v[:, 1] * 0.45)))
    side = smooth(0.55, 0.75, np.abs(normals[:, 0])) * smooth(0.018, 0.022, v[:, 1]) * smooth(0.082, 0.074, v[:, 1])
    laces = smooth(0.004, 0.0028, np.abs((along * 9) % 1 - 0.5) * 0.02) * smooth(0.022, 0.017, np.abs(x)) * smooth(0.45, 0.6, normals[:, 1]) * (along > 0.25) * (along < 0.95)
    white = np.maximum(stripes * side, laces)[:, None]
    out = out * (1 - white) + 3.2 * white
    sole = smooth(0.014, 0.011, v[:, 1])[:, None]
    return np.clip(out * (1 - sole) + 2.6 * sole, 0, 4) * 0.25
