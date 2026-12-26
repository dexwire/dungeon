"""Turns the lion sculpt into Blender objects. make.py <work dir> [view ...] renders a quick look, unbaked."""
import bpy, numpy as np
import lion
from skeleton import *
from util import *
import scene, model                                            # the owl's node and mesh helpers, the gargoyle's materials
from scene import Nodes, srgb, mesh_object, set_weights, clean, join

SCULPT_TRIS, HIDE_TRIS, SOLID_KEEP = 150000, 10500, .55


def stone_material():
    """Carved jade-grey stone: deep green in the cuts, pale worn high points, a few veins."""
    s = Nodes('hide'); s.pos = s.n('TexCoord').outputs['Object']; col = s.n('VertexColor', layer_name='Col').outputs[0]
    big, mid, fine = s.noise(6, 5, .6), s.noise(30, 6, .62), s.noise(150, 4, .6)
    warp = s.mix(.10, s.pos, s.n('TexNoise').outputs[1], 'ADD'); crack = s.math('MAXIMUM', s.ramp(s.cells(5.5, vec=warp), 0, .022), s.math('SUBTRACT', 1, s.ramp(big, .52, .62)))
    vein = s.ramp(s.math('ABSOLUTE', s.math('SUBTRACT', s.noise(4.2, 6, .62, None, 1.8), .5)), 0, .022, 1, 0)
    ao = s.n('AmbientOcclusion', samples=8); ao.inputs['Distance'].default_value = .035; cav = s.ramp(ao.outputs[1], .40, .92, 1, 0); edge = s.ramp(s.n('NewGeometry').outputs['Pointiness'], .505, .57)
    c = s.mix(1, col, s.mix(s.ramp(big, .32, .68), (.70, .80, .74, 1), (1.22, 1.16, 1.12, 1)), 'MULTIPLY'); c = s.mix(s.math('MULTIPLY', vein, .35), c, (.42, .52, .42, 1))
    c = s.mix(s.math('MULTIPLY', cav, .80), c, (.010, .034, .026, 1)); c = s.mix(s.math('MULTIPLY', s.math('SUBTRACT', 1, crack), .7), c, (.012, .022, .018, 1)); c = s.mix(s.math('MULTIPLY', edge, s.ramp(mid, .3, .6, .15, .55)), c, (.46, .53, .44, 1))
    h = s.math('ADD', s.math('MULTIPLY', crack, .5), s.math('MULTIPLY', mid, .55)); h = s.math('ADD', h, s.math('MULTIPLY', fine, .16))
    return model.finish(s, c, s.ramp(mid, .3, .7, .70, .42), h, .0045)


def glow_material():
    m = model.glow_material(); m.name = 'LionGlow'; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (.35, .22, .05, 1); b.inputs['Emission Color'].default_value = (1, .62, .16, 1); return m


def thin(ob, target):
    """Decimate, but spend the triangles on the face."""
    v = np.empty(len(ob.data.vertices) * 3, 'f'); ob.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3); keep = np.round(smooth(.37, .27, np.linalg.norm(v - head_xf((0, -.20, -.07)), axis=1)), 1)
    g = ob.vertex_groups.new(name='keep')
    for x in np.unique(keep): g.add(np.nonzero(keep == x)[0].tolist(), float(1 - x * .8), 'REPLACE')
    bpy.context.view_layer.objects.active = ob
    for _ in range(3):
        now = len(ob.data.polygons)
        if now < target * 1.08: break
        m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = target / now; m.vertex_group = 'keep'; m.vertex_group_factor = 1; bpy.ops.object.modifier_apply(modifier='d')
    ob.vertex_groups.clear()


def paint(ob):
    v = np.empty(len(ob.data.vertices) * 3, 'f'); ob.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3).astype(float)
    ob.data.color_attributes['Col'].data.foreach_set('color', np.c_[srgb(lion.hide_color(v)), np.ones(len(v))].astype('f').ravel()); set_weights(ob, lion.hide_weights(v)); ob.data.set_sharp_from_angle(angle=np.radians(75))


def build():
    """-> {'Sculpt', 'Hide', 'Glow'}; Sculpt is the detailed twin of Hide"""
    bpy.ops.wm.read_factory_settings(use_empty=True); mats = {'hide': stone_material(), 'horn': scene.surface('horn').m, 'glow': glow_material()}
    v, f = lion.sculpt_hide(); f = model.outward(v, f); n = len(v); fine = mesh_object('sculpt', v, f.tolist(), [mats['hide']], None, np.zeros((n, 3)), np.zeros((n, 3))); thin(fine, SCULPT_TRIS)
    game = fine.copy(); game.data = fine.data.copy(); bpy.context.scene.collection.objects.link(game); thin(game, HIDE_TRIS); paint(fine); paint(game)
    for o in (fine, game): o.data.attributes.new('piece', 'INT', 'POINT')
    groups = {'Sculpt': [fine], 'Hide': [game], 'Glow': []}; parts = lion.sided(lion.solids())
    for name, ps in (('Sculpt', parts), ('Hide', parts), ('Glow', lion.glow())):
        for i, p in enumerate(ps):
            o = mesh_object(f'{name}{i}', p.v, [list(map(int, q)) for q in p.f], [mats[p.mat]], None, srgb(p.col), p.aux); set_weights(o, p.w); clean(o, int(sum(len(q) - 2 for q in p.f) * SOLID_KEEP) if name == 'Hide' else None)
            if name != 'Glow': o.data.attributes.new('piece', 'INT', 'POINT').data.foreach_set('value', np.full(len(o.data.vertices), i + 1, 'i'))
            groups[name].append(o)
    return {k: join(v, k) for k, v in groups.items()}


VIEWS = {'front': ((0, -5.2, 1.0), (0, 0, .74), 50), 'quarter': ((2.3, -2.9, 1.25), (0, .05, .72), 50), 'face': ((.35, -2.0, 1.12), (0, -.5, .97), 50), 'side': ((3.6, -.2, 1.0), (0, .05, .72), 50), 'back': ((-2.0, 3.0, 1.5), (0, .1, .75), 50)}

if __name__ == '__main__':
    import preview
    obs = build(); show = 'Hide' if '--game' in sys.argv else 'Sculpt'; print({k: sum(len(p.vertices) - 2 for p in o.data.polygons) for k, o in obs.items()}, flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=f'{sys.argv[1]}/look.blend'); bpy.data.objects.remove(obs['Hide' if show == 'Sculpt' else 'Sculpt']); preview.lights(); preview.VIEWS = VIEWS
    preview.shoot(f'{sys.argv[1]}/', [a for a in sys.argv[2:] if a[0] != '-'] or ['quarter', 'face', 'side'], 640, 16)
