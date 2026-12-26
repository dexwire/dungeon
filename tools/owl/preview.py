"""Quick Cycles look at the unbaked model: preview.py <tex dir> <out prefix> [view ...]"""
import sys, bpy, numpy as np
from mathutils import Vector
import scene

VIEWS = {'front': ((0, -4.2, 1.7), (0, 0, 1.62), 45), 'full': ((0, -7.2, 1.35), (0, 0, 1.38), 45), 'face': ((.12, -1.5, 1.98), (0, 0, 1.93), 50), 'back': ((1.6, 6.4, 1.9), (0, 0, 1.4), 45),
         'side': ((4.8, -4.2, 1.6), (0, 0, 1.3), 45), 'hand': ((1.0, -1.3, 1.25), (.56, -.10, 1.06), 60), 'glove': ((-1.0, -1.3, 1.25), (-.56, -.10, 1.06), 60), 'feet': ((.7, -1.9, .7), (0, -.05, .28), 50), 'chest': ((0, -2.0, 1.55), (0, 0, 1.42), 60)}


def lights():
    sc = bpy.context.scene
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.10, .13, .18, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7
    for p, c, e, s in (((-1.5, -4, 3.6), (1, .93, .85), 230, 2.0), ((-3.2, 2.2, 3), (.25, .6, 1), 420, 1.2), ((3.2, 1.8, 2.2), (1, .42, .28), 380, 1.2), ((0, -3, .4), (.6, .35, 1), 50, 2)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.color = c; l.size = s
        o = bpy.data.objects.new('l', l); o.location = p; o.rotation_euler = (Vector((0, 0, 1.4)) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)


def shoot(out, views, px=720, spp=20):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = spp; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3; sc.cycles.transparent_max_bounces = 12
    sc.render.resolution_x = sc.render.resolution_y = px; sc.render.use_persistent_data = True; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.render.image_settings.file_format = 'PNG'
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    for v in views:
        p, t, f = VIEWS[v]
        cam.lens = f; co.location = p; co.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{out}{v}.png'; bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    import os
    tex, out, views = sys.argv[1], sys.argv[2], sys.argv[3:]
    blend = f'{tex}/owl.blend'
    if '--keep' in views:                       # reuse the last build
        views.remove('--keep'); bpy.ops.wm.open_mainfile(filepath=blend)
    else:
        for k, o in scene.build(tex).items():
            print(k, sum(len(p.vertices) - 2 for p in o.data.polygons), 'tris')
        lights(); bpy.ops.wm.save_as_mainfile(filepath=blend)
    shoot(out, views)
