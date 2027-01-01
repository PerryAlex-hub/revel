import os
import sys

import bpy
import numpy as np

COUNT, WIDE, PIXELS = 26000, 1.0, 768


def main(out):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rng = np.random.default_rng(4)
    base = rng.uniform(0, WIDE, (COUNT, 2))
    turn = rng.uniform(0, 2 * np.pi, COUNT)
    tall, bend, thick = rng.uniform(0.018, 0.04, COUNT), rng.uniform(0.3, 1.25, COUNT), rng.uniform(0.0014, 0.0028, COUNT)
    way = np.column_stack([np.cos(turn), np.sin(turn)])
    side = np.column_stack([-way[:, 1], way[:, 0]])
    lush = np.array([0.055, 0.17, 0.03])
    light, dry = np.array([0.14, 0.27, 0.055]), np.array([0.27, 0.26, 0.1])
    mix = rng.uniform(0, 1, COUNT)[:, None]
    tint = lush * (1 - mix) + light * mix
    tint = np.where(rng.uniform(0, 1, COUNT)[:, None] < 0.035, dry, tint) * rng.uniform(0.75, 1.2, COUNT)[:, None]
    verts, faces, colours = [], [], []
    for copy_x in (-1, 0, 1):
        for copy_y in (-1, 0, 1):
            at = base + [copy_x * WIDE, copy_y * WIDE]
            near = np.nonzero(((at > -0.06) & (at < WIDE + 0.06)).all(axis=1))[0]
            for i in near:
                start = len(verts)
                for step in range(4):
                    t = step / 3
                    lean = np.sin(bend[i] * t) * tall[i]
                    flat = at[i] + way[i] * lean
                    half = side[i] * thick[i] * (1 - t * 0.85)
                    high = np.cos(bend[i] * t) * tall[i] * t
                    verts += [(*(flat - half), high), (*(flat + half), high)]
                    colours += [(*(tint[i] * (0.45 + 0.75 * t)), 1)] * 2
                faces += [(start + 2 * s, start + 2 * s + 1, start + 2 * s + 3, start + 2 * s + 2) for s in range(3)]
    mesh = bpy.data.meshes.new("grass")
    mesh.from_pydata(verts, [], faces)
    layer = mesh.color_attributes.new("paint", "FLOAT_COLOR", "POINT")
    layer.data.foreach_set("color", np.array(colours, np.float32).ravel())
    blades = bpy.data.objects.new("grass", mesh)
    scene = bpy.context.scene
    scene.collection.objects.link(blades)
    soil = bpy.data.meshes.new("soil")
    soil.from_pydata([(-1, -1, 0), (2, -1, 0), (2, 2, 0), (-1, 2, 0)], [], [(0, 1, 2, 3)])
    ground = bpy.data.objects.new("soil", soil)
    scene.collection.objects.link(ground)
    for made, colour in ((blades, None), (ground, (0.03, 0.045, 0.015, 1))):
        material = bpy.data.materials.new("m")
        material.use_nodes = True
        nodes, links = material.node_tree.nodes, material.node_tree.links
        paint = nodes["Principled BSDF"]
        paint.inputs["Roughness"].default_value = 0.7
        if colour:
            paint.inputs["Base Color"].default_value = colour
        else:
            source = nodes.new("ShaderNodeVertexColor")
            source.layer_name = "paint"
            links.new(source.outputs[0], paint.inputs["Base Color"])
        made.data.materials.append(material)
    eye = bpy.data.objects.new("eye", bpy.data.cameras.new("eye"))
    eye.data.type, eye.data.ortho_scale, eye.location = "ORTHO", WIDE, (WIDE / 2, WIDE / 2, 1)
    scene.collection.objects.link(eye)
    scene.camera = eye
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 2.2, 0.6, (0.5, 0.3, 0)
    scene.collection.objects.link(sun)
    scene.world = bpy.data.worlds.new("w")
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 1.1
    scene.render.engine = "CYCLES"
    scene.cycles.samples, scene.cycles.use_denoising = 40, False
    scene.render.resolution_x = scene.render.resolution_y = PIXELS
    scene.view_settings.view_transform = "Standard"
    scene.render.filepath = os.path.join(out, "grass.png")
    bpy.ops.render.render(write_still=True)
    from PIL import Image
    Image.open(scene.render.filepath).convert("RGB").save(os.path.join(out, "grass.webp"), quality=66, method=6)


main(sys.argv[1])
