"""Builds the gargoyle end to end: build.py <work dir> <out.glb> [--reuse] [--small]   (--reuse redoes only the rig and clips; --small leaves out the moves only the big one has)"""
import os, sys, bpy
import model, clips, bake
from bake import log, unwrap, baked_material

work, out = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
bake.work, bake.SIZE = work, {'Hide': 2048, 'Wings': 1024}
baked = f'{work}/gargoyle.blend'
if '--reuse' in sys.argv:
    bpy.ops.wm.open_mainfile(filepath=baked); obs = {k: bpy.data.objects[k] for k in ('Hide', 'Wings', 'Glow')}
else:
    obs = model.build(); log({k: sum(len(p.vertices) - 2 for p in o.data.polygons) for k, o in obs.items()})
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.use_denoising = False; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .30
    for o in obs.values(): o.data.validate()
    sculpt = obs.pop('Sculpt'); sculpt.hide_render = True      # must not shade the light mesh it overlaps
    for k in bake.SIZE:
        unwrap(obs[k]); log('unwrapped', k); baked_material(obs[k], 'Gargoyle' + k, sculpt if k == 'Hide' else None)
    bpy.data.objects.remove(sculpt)
    obs['Hide'].data.attributes.remove(obs['Hide'].data.attributes['piece'])
    for o in obs.values():
        for n in ('Col', 'Aux'): o.data.color_attributes.remove(o.data.color_attributes[n])
    bpy.ops.wm.save_as_mainfile(filepath=baked)
rig = clips.armature(); clips.bind(rig, list(obs.values())); clips.bake_clips(rig, {k: c for k, c in clips.CLIPS.items() if '--small' not in sys.argv or k not in ('Slam', 'Spit')}); log('animated')
bake.export(out); log('exported', os.path.getsize(out) // 1024, 'KB')
