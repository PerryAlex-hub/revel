import bpy
import numpy as np

from body import BONES

NAMES = list(BONES)


def smooth(low, high, x):
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


class Piece:
    def __init__(self, name, body, group, keep=lambda centre: True):
        faces = [f for f in body.groups[group] if keep(body.verts[[c[0] for c in f]].mean(axis=0))]
        used = np.unique([c[0] for f in faces for c in f])
        place = {old: new for new, old in enumerate(used)}
        self.name = name
        self.verts = body.verts[used].copy()
        self.weights = body.weights[used].copy()
        self.faces = [[place[c[0]] for c in f] for f in faces]
        self.uvs = [[body.uvs[c[1]] for c in f] for f in faces]
        self.source = used

    def normals(self):
        out = np.zeros_like(self.verts)
        for f in self.faces:
            a, b, c = self.verts[f[0]], self.verts[f[1]], self.verts[f[2]]
            out[f] += np.cross(b - a, c - a)
        return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)

    def rims(self):
        count, near = {}, {}
        for f in self.faces:
            for a, b in zip(f, f[1:] + f[:1]):
                count[tuple(sorted((a, b)))] = count.get(tuple(sorted((a, b))), 0) + 1
        for a, b in [edge for edge, n in count.items() if n == 1]:
            near.setdefault(a, []).append(b)
            near.setdefault(b, []).append(a)
        loops, seen = [], set()
        for start in near:
            stack, loop = [start], []
            while stack:
                at = stack.pop()
                if at in seen:
                    continue
                seen.add(at)
                loop.append(at)
                stack += near[at]
            if loop:
                loops.append(loop)
        return loops


def to_blender(v):
    v = np.asarray(v)
    return np.stack([v[..., 0], -v[..., 2], v[..., 1]], axis=-1)


def from_blender(v):
    v = np.asarray(v)
    return np.stack([v[..., 0], v[..., 2], -v[..., 1]], axis=-1)


def make(piece, name=None):
    mesh = bpy.data.meshes.new(name or piece.name)
    mesh.from_pydata(to_blender(piece.verts).tolist(), [], piece.faces)
    layer = mesh.uv_layers.new(name="uv")
    layer.data.foreach_set("uv", np.array([uv for face in piece.uvs for uv in face]).ravel())
    mesh.shade_smooth()
    made = bpy.data.objects.new(name or piece.name, mesh)
    bpy.context.collection.objects.link(made)
    return made


def shape_of(made):
    graph = bpy.context.evaluated_depsgraph_get()
    mesh = made.evaluated_get(graph).data
    out = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get("co", out)
    return from_blender(out.reshape(-1, 3))


def drape(piece, collider, pins, frames=45, levels=2, stiff=12, fold=0.35):
    made = make(piece)
    group = made.vertex_groups.new(name="pin")
    for i, amount in enumerate(pins):
        if amount > 0:
            group.add([i], float(amount), "REPLACE")
    subdivide = made.modifiers.new("fine", "SUBSURF")
    subdivide.levels = subdivide.render_levels = levels
    cloth = made.modifiers.new("cloth", "CLOTH")
    settings = cloth.settings
    settings.quality = 8
    settings.mass = 0.18
    settings.tension_stiffness = settings.compression_stiffness = stiff
    settings.shear_stiffness = stiff * 0.5
    settings.bending_stiffness = fold
    settings.air_damping = 2
    settings.vertex_group_mass = "pin"
    settings.pin_stiffness = 1
    cloth.collision_settings.distance_min = 0.004
    cloth.collision_settings.collision_quality = 4
    cloth.collision_settings.use_self_collision = False
    cloth.point_cache.frame_end = frames
    if not any(m.type == "COLLISION" for m in collider.modifiers):
        collider.modifiers.new("hit", "COLLISION")
        collider.collision.thickness_outer = 0.004
        collider.collision.cloth_friction = 8
    scene = bpy.context.scene
    for frame in range(1, frames + 1):
        scene.frame_set(frame)
    fine = shape_of(made)
    bpy.data.objects.remove(made)
    scene.frame_set(1)
    return fine
