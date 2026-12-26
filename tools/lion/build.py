"""Builds the guardian lion end to end: build.py <work dir> <out.glb> [--reuse]   (--reuse redoes only the rig and clips)"""
import os, sys, bpy
from skeleton import *
import make, moves, clips, bake
from bake import log, unwrap, baked_material

work, out = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
bake.work, bake.SIZE = work, {'Hide': 1024}
baked = f'{work}/lion.blend'
if '--reuse' in sys.argv:
    bpy.ops.wm.open_mainfile(filepath=baked); obs = {k: bpy.data.objects[k] for k in ('Hide', 'Glow')}
else:
    obs = make.build(); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.use_denoising = False; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .20
    for o in obs.values(): o.data.validate()
    sculpt = obs.pop('Sculpt'); sculpt.hide_render = True; unwrap(obs['Hide']); log('unwrapped'); baked_material(obs['Hide'], 'LionHide', sculpt); bpy.data.objects.remove(sculpt)
    obs['Hide'].data.attributes.remove(obs['Hide'].data.attributes['piece'])
    for o in obs.values():
        for n in ('Col', 'Aux'): o.data.color_attributes.remove(o.data.color_attributes[n])
    bpy.ops.wm.save_as_mainfile(filepath=baked)
rig = clips.armature('Lion', moves.Pose.bones); clips.bind(rig, list(obs.values())); clips.bake_clips(rig, moves.CLIPS, moves.LOOPS); log('animated')
bake.export(out); log('exported', os.path.getsize(out) // 1024, 'KB')
