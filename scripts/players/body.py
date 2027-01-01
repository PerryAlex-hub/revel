import json

import numpy as np

BONES = {
    "hips": None, "spine": "hips", "chest": "spine", "neck": "chest", "head": "neck",
    **{name + side: parent + (side if parent not in ("hips", "chest") else "") for side in "LR" for name, parent in [
        ("shoulder", "chest"), ("arm", "shoulder"), ("fore", "arm"), ("hand", "fore"), ("thigh", "hips"), ("shin", "thigh"), ("foot", "shin"), ("toe", "foot")]},
}
SOURCE = {
    "root": "hips", "pelvis": "hips", "spine05": "hips", "spine04": "spine", "spine03": "spine", "spine02": "chest", "spine01": "chest", "neck01": "neck", "head": "head",
    "clavicle": "shoulder", "upperarm01": "arm", "lowerarm01": "fore", "wrist": "hand", "upperleg01": "thigh", "lowerleg01": "shin", "foot": "foot", "toe": "toe",
}
HEADS = {"hips": "root", "spine": "spine04", "chest": "spine02", "neck": "neck01", "head": "head", "shoulder": "clavicle", "arm": "upperarm01", "fore": "lowerarm01", "hand": "wrist", "thigh": "upperleg01", "shin": "lowerleg01", "foot": "foot", "toe": "toe2-1"}


class Body:
    def __init__(self, data, targets):
        self.data = data
        verts, uvs, self.groups, group = [], [], {}, None
        for line in open(f"{data}/3dobjs/base.obj"):
            kind, *rest = line.split() or [""]
            if kind == "v":
                verts.append([float(x) for x in rest[:3]])
            elif kind == "vt":
                uvs.append([float(x) for x in rest[:2]])
            elif kind == "g":
                group = self.groups.setdefault(rest[0], [])
            elif kind == "f":
                group.append([[int(x) - 1 for x in corner.split("/")[:2]] for corner in rest])
        self.verts, self.uvs = np.array(verts), np.array(uvs)
        for name, amount in targets.items():
            for line in open(f"{data}/targets/{name}.target"):
                if line[0] not in "0123456789":
                    continue
                i, *move = line.split()
                self.verts[int(i)] += amount * np.array([float(x) for x in move])
        self.verts *= 0.1
        self.skeleton(data)

    def skeleton(self, data):
        rig = json.load(open(f"{data}/rigs/default.mhskel"))
        mean = lambda joint: self.verts[rig["joints"][joint]].mean(axis=0)
        names = list(BONES)

        def owner(bone):
            while True:
                stem, _, side = bone.partition(".")
                plain = "toe" if stem.startswith("toe") else stem
                if plain in SOURCE:
                    name = SOURCE[plain]
                    return names.index(name + side if name + side in BONES else name)
                bone = rig["bones"][bone]["parent"]

        self.heads = {}
        for bone in names:
            stem, side = (bone, "") if bone in HEADS else (bone[:-1], "." + bone[-1])
            source = HEADS[stem] + side
            self.heads[bone] = mean(rig["bones"][source]["head"])
        self.crown = mean(rig["bones"]["head"]["tail"])
        self.weights = np.zeros((len(self.verts), len(names)))
        for bone, pairs in json.load(open(f"{data}/rigs/default_weights.mhw"))["weights"].items():
            for i, amount in pairs:
                self.weights[i, owner(bone)] += amount
        total = self.weights.sum(axis=1, keepdims=True)
        self.weights /= np.where(total == 0, 1, total)
        floor = self.verts[np.unique([c[0] for f in self.groups["body"] for c in f])][:, 1].min()
        self.verts[:, 1] -= floor
        self.crown[1] -= floor
        for head in self.heads.values():
            head[1] -= floor
