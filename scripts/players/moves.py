import json
import sys

import numpy as np

from body import Body

INCH = 0.0254 / 0.45


def parse(path):
    lines, joints, stack, i = open(path).read().split("\n"), [], [], 0
    while not lines[i].startswith("MOTION"):
        words = lines[i].split()
        if words and words[0] in ("ROOT", "JOINT", "End"):
            joints.append({"name": words[1] if words[0] != "End" else joints[stack[-1]]["name"] + "End", "parent": stack[-1] if stack else None, "channels": []})
            stack.append(len(joints) - 1)
        elif words and words[0] == "OFFSET":
            joints[stack[-1]]["offset"] = np.array([float(x) for x in words[1:]])
        elif words and words[0] == "CHANNELS":
            joints[stack[-1]]["channels"] = words[2:]
        elif words and words[0] == "}":
            stack.pop()
        i += 1
    return joints, np.array([[float(x) for x in line.split()] for line in lines[i + 3 :] if line.strip()])


def turn(axis, degrees):
    a = np.radians(degrees)
    c, s, o = np.cos(a), np.sin(a), np.zeros_like(a)
    rows = {"X": [[o + 1, o, o], [o, c, -s], [o, s, c]], "Y": [[c, o, s], [o, o + 1, o], [-s, o, c]], "Z": [[c, -s, o], [s, c, o], [o, o, o + 1]]}[axis]
    return np.array(rows).transpose(2, 0, 1)


def follow(joints, data):
    at, turned, k = {}, {}, 0
    for joint in joints:
        place, mine = np.tile(joint["offset"], (len(data), 1)), np.tile(np.eye(3), (len(data), 1, 1))
        for channel in joint["channels"]:
            if channel.endswith("position"):
                place[:, "XYZ".index(channel[0])] = data[:, k]
            else:
                mine = mine @ turn(channel[0], data[:, k])
            k += 1
        if joint["parent"] is not None:
            parent = joints[joint["parent"]]["name"]
            place, mine = at[parent] + np.einsum("nij,nj->ni", turned[parent], place), turned[parent] @ mine
        at[joint["name"]], turned[joint["name"]] = place, mine
    return {name: place * INCH for name, place in at.items()}, {name: way @ way[0].T for name, way in turned.items()}


def quaternion(m):
    w = np.sqrt(np.maximum(0, 1 + m[:, 0, 0] + m[:, 1, 1] + m[:, 2, 2])) / 2
    x = np.sqrt(np.maximum(0, 1 + m[:, 0, 0] - m[:, 1, 1] - m[:, 2, 2])) / 2 * np.where(m[:, 2, 1] < m[:, 1, 2], -1, 1)
    y = np.sqrt(np.maximum(0, 1 - m[:, 0, 0] + m[:, 1, 1] - m[:, 2, 2])) / 2 * np.where(m[:, 0, 2] < m[:, 2, 0], -1, 1)
    z = np.sqrt(np.maximum(0, 1 - m[:, 0, 0] - m[:, 1, 1] + m[:, 2, 2])) / 2 * np.where(m[:, 1, 0] < m[:, 0, 1], -1, 1)
    return np.column_stack([x, y, z, w])


def main(makehuman, motion, out, first, last, step):
    body = Body(makehuman, {"macrodetails/african-male-young": 1, "macrodetails/universal-male-young-averagemuscle-averageweight": 1, "macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions": 0.8})
    tall = body.verts[np.unique([c[0] for f in body.groups["body"] for c in f])][:, 1].max()
    heads = {name: place * 1.84 / tall for name, place in body.heads.items()}
    at, turned = follow(*parse(motion))
    legs = lambda p: np.linalg.norm(p["LeftUpLeg"][0] - p["LeftLeg"][0]) + np.linalg.norm(p["LeftLeg"][0] - p["LeftFoot"][0])
    mine = np.linalg.norm(heads["thighL"] - heads["shinL"]) + np.linalg.norm(heads["shinL"] - heads["footL"])
    at = {name: place * mine / legs(at) for name, place in at.items()}

    boot = (at["RightFoot"] + at["RightToeBase"]) / 2
    speed = np.gradient(boot, axis=0)
    hit = int(np.linalg.norm(speed, axis=1)[10:].argmax()) + 10
    way = np.arctan2(speed[hit, 0], speed[hit, 2])
    forward = np.array([np.sin(way), 0, np.cos(way)])
    while (boot[hit] - at["LeftFoot"][hit]) @ forward < 0.12:
        hit += 1
    c, s = np.cos(-way), np.sin(-way)
    spin = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    floor = min(at["LeftToeBase"][1:, 1].min(), at["RightToeBase"][1:, 1].min())
    origin = np.array([boot[hit, 0], floor - 0.02, boot[hit, 2]])
    at = {name: (place - origin) @ spin.T for name, place in at.items()}
    turned = {name: spin @ m for name, m in turned.items()}

    hips, chest, head = turned["Hips"], turned["Spine1"], turned["Head"]
    pelvis = (at["LeftUpLeg"] + at["RightUpLeg"]) / 2 - np.einsum("nij,j->ni", hips, (heads["thighL"] + heads["thighR"]) / 2 - heads["hips"])
    middle = (hips + chest) / 2
    top = pelvis + np.einsum("nij,j->ni", hips, heads["spine"] - heads["hips"]) + np.einsum("nij,j->ni", middle, heads["chest"] - heads["spine"])
    columns = [pelvis, quaternion(hips), quaternion(chest), quaternion(head)]
    for side, long in (("L", "Left"), ("R", "Right")):
        shoulder = top + np.einsum("nij,j->ni", chest, heads["arm" + side] - heads["chest"])
        arm = lambda p: np.linalg.norm(p[long + "Arm"][0] - p[long + "ForeArm"][0]) + np.linalg.norm(p[long + "ForeArm"][0] - p[long + "Hand"][0])
        size = (np.linalg.norm(heads["arm" + side] - heads["fore" + side]) + np.linalg.norm(heads["fore" + side] - heads["hand" + side])) / arm(at)
        columns += [shoulder + (at[long + "Hand"] - at[long + "Arm"]) * size, turned[long + "Arm"] @ np.array([0, 0, -1.0])]
    for side, long in (("L", "Left"), ("R", "Right")):
        columns += [at[long + "Foot"], turned[long + "UpLeg"] @ np.array([0, 0, 1.0]), quaternion(turned[long + "Foot"])]
    table = np.concatenate(columns, axis=1)
    frames = np.arange(hit - int(first) * int(step), hit + int(last) * int(step) + 1, int(step))
    print("hit", hit, "pelvis", pelvis[frames[0]].round(2), pelvis[hit].round(2), pelvis[frames[-1]].round(2), "ankle at hit", at["RightFoot"][hit].round(3), "standing", at["LeftFoot"][hit].round(3))
    json.dump({"rate": 120 / int(step), "hit": int(first), "wide": table.shape[1], "values": np.round(table[frames] * 1000).astype(int).ravel().tolist()}, open(out, "w"), separators=(",", ":"))


if __name__ == "__main__":
    main(*sys.argv[1:])
