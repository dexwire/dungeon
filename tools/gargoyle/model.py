"""Turns the sculpt into Blender objects with procedural materials, ready to look at or bake."""
import bpy, numpy as np
import body
from util import *
import scene                                              # shared with the owl: node helpers, mesh and weight setup
from scene import Nodes, srgb, mesh_object, set_weights, clean, join

SCULPT_TRIS, HIDE_TRIS, SOLID_KEEP = 120000, 30000, .45       # the fine sculpt is only baked from; the game draws the light one


def hide_material():
    """Weathered stone skin: broad painted planes, dark cracks and pale scuffed edges."""
    s = Nodes('hide'); s.pos = s.n('TexCoord').outputs['Object']
    col = s.n('VertexColor', layer_name='Col').outputs[0]
    m = s.n('Mapping'); m.inputs['Scale'].default_value = (1, 1, .38); s.put(m.inputs[0], s.pos)
    big, mid, fine, dab = s.noise(5, 5, .6), s.noise(24, 6, .62), s.noise(120, 4, .6), s.noise(19, 4, .55, m.outputs[0], 1.4)
    warp = s.n('MixRGB', blend_type='ADD'); warp.inputs[0].default_value = .05; s.put(warp.inputs[1], s.pos); nz = s.n('TexNoise'); nz.inputs['Scale'].default_value = 9; s.put(nz.inputs['Vector'], s.pos); s.put(warp.inputs[2], nz.outputs[1])
    crack = s.ramp(s.cells(6.5, vec=warp.outputs[0]), 0, .030); scale = s.ramp(s.cells(27, vec=warp.outputs[0]), 0, .11); gate = s.ramp(big, .50, .62)
    crack = s.math('MAXIMUM', crack, s.math('SUBTRACT', 1, gate))
    ao = s.n('AmbientOcclusion', samples=6); ao.inputs['Distance'].default_value = .07; cav = s.ramp(ao.outputs[1], .35, .90, 1, 0)
    geo = s.n('NewGeometry'); edge = s.ramp(geo.outputs['Pointiness'], .505, .56)
    c = s.mix(1, col, s.mix(s.ramp(dab, .34, .66), (.66, .67, .76, 1), (1.24, 1.17, 1.08, 1)), 'MULTIPLY')
    c = s.mix(s.math('MULTIPLY', s.ramp(mid, .54, .70), .10), c, (.26, .24, .27, 1))
    c = s.mix(s.math('MULTIPLY', s.ramp(s.noise(3.2, 4, .6), .54, .70), .35), c, (.045, .075, .080, 1))
    c = s.mix(s.math('MULTIPLY', cav, .72), c, (.018, .015, .024, 1)); c = s.mix(s.math('MULTIPLY', s.math('SUBTRACT', 1, crack), .75), c, (.015, .013, .018, 1))
    c = s.mix(s.math('MULTIPLY', s.math('SUBTRACT', 1, scale), .10), c, (.02, .018, .024, 1)); c = s.mix(s.math('MULTIPLY', edge, s.ramp(mid, .3, .6, .10, .45)), c, (.36, .34, .34, 1))
    h = s.math('ADD', s.math('MULTIPLY', crack, .55), s.math('MULTIPLY', scale, .07)); h = s.math('ADD', h, s.math('MULTIPLY', dab, 1.1)); h = s.math('ADD', h, s.math('MULTIPLY', mid, .55)); h = s.math('ADD', h, s.math('MULTIPLY', fine, .10))
    return finish(s, c, s.ramp(mid, .3, .7, .86, .56), h, .0075)


def membrane_material():
    s = Nodes('membrane'); s.pos = s.n('TexCoord').outputs['Object']
    col = s.n('VertexColor', layer_name='Col').outputs[0]; ax = s.n('SeparateColor'); s.t.links.new(s.n('VertexColor', layer_name='Aux').outputs[0], ax.inputs[0]); wear, along, across = ax.outputs[:3]
    v = s.n('CombineXYZ'); s.put(v.inputs[0], s.math('MULTIPLY', across, 9)); s.put(v.inputs[1], s.math('MULTIPLY', along, 2.2)); nz = s.noise(2.0, 4, .6, v.outputs[0])
    vein = s.ramp(s.cells(1.0, vec=s.mix(.20, v.outputs[0], s.n('TexNoise').outputs[1], 'ADD')), 0, .06); fine = s.ramp(s.cells(16), 0, .08); mid = s.noise(9, 6, .65); dab = s.noise(3.5, 6, .6, None, 1.5)
    c = s.mix(1, col, s.mix(s.ramp(dab, .35, .65), (.68, .70, .74, 1), (1.32, 1.26, 1.18, 1)), 'MULTIPLY'); c = s.mix(s.math('MULTIPLY', s.math('SUBTRACT', 1, vein), .55), c, (.10, .035, .035, 1)); c = s.mix(s.math('MULTIPLY', s.math('SUBTRACT', 1, fine), .18), c, (.03, .025, .03, 1))
    c = s.mix(s.math('MULTIPLY', wear, .45), c, (.055, .035, .035, 1))
    h = s.math('ADD', s.math('MULTIPLY', vein, -.6), s.math('MULTIPLY', mid, .7)); h = s.math('ADD', h, s.math('MULTIPLY', nz, .9))
    return finish(s, c, s.ramp(mid, .3, .7, .72, .50), h, .010)


def finish(s, c, rough, h, dist):
    bp = s.n('Bump'); bp.inputs['Strength'].default_value = 1; bp.inputs['Distance'].default_value = dist; s.put(bp.inputs['Height'], h)
    s.put(s.bsdf.inputs['Base Color'], c); s.put(s.bsdf.inputs['Roughness'], rough); s.put(s.bsdf.inputs['Normal'], bp.outputs[0])
    return s.m


def glow_material():
    s = Nodes('GargoyleGlow'); s.bsdf.inputs['Base Color'].default_value = (.05, .3, .2, 1); s.bsdf.inputs['Emission Color'].default_value = (.16, 1, .58, 1); s.bsdf.inputs['Emission Strength'].default_value = 3
    return s.m


def thin(ob, target):
    """Decimate, but spend the triangles on the face and hands."""
    v = np.empty(len(ob.data.vertices) * 3, 'f'); ob.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
    keep = np.maximum(smooth(.42, .26, np.linalg.norm(v - body.head_xf(V(0, -.13, -.02)), axis=1)), .45 * smooth(1.42, 1.30, v[:, 2]) * smooth(.80, .90, np.abs(v[:, 0])))
    g = ob.vertex_groups.new(name='keep'); q = np.round(keep, 1)
    for x in np.unique(q):
        g.add(np.nonzero(q == x)[0].tolist(), float(1 - x * .85), 'REPLACE')
    tris = len(ob.data.polygons); bpy.context.view_layer.objects.active = ob
    for _ in range(3):                                        # the weighting makes one pass fall short of the target
        now = len(ob.data.polygons)
        if now < target * 1.08:
            break
        m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = target / now; m.vertex_group = 'keep'; m.vertex_group_factor = 1; bpy.ops.object.modifier_apply(modifier='d')
    ob.vertex_groups.clear()
    print('hide', tris, '->', len(ob.data.polygons), flush=True)


def outward(v, f):
    return f if (v[f[:, 0]] * np.cross(v[f[:, 1]], v[f[:, 2]])).sum() > 0 else f[:, ::-1]


def paint(ob):
    """Vertex colour and skin weights, worked out from where each vertex sits."""
    v = np.empty(len(ob.data.vertices) * 3, 'f'); ob.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3).astype(float); c = srgb(body.hide_color(v))
    ob.data.color_attributes['Col'].data.foreach_set('color', np.c_[c, np.ones(len(v))].astype('f').ravel()); set_weights(ob, body.hide_weights(v)); ob.data.set_sharp_from_angle(angle=np.radians(70))


def build():
    """-> {'Sculpt', 'Hide', 'Wings', 'Glow'}; Sculpt is the detailed twin of Hide"""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = {'hide': hide_material(), 'membrane': membrane_material(), 'horn': scene.surface('horn').m, 'glow': glow_material()}; mats['hide2'] = mats['hide']
    v, f = body.sculpt_hide(); f = outward(v, f); n = len(v)
    fine = mesh_object('sculpt', v, f.tolist(), [mats['hide']], None, np.zeros((n, 3)), np.zeros((n, 3))); thin(fine, SCULPT_TRIS)
    game = fine.copy(); game.data = fine.data.copy(); bpy.context.scene.collection.objects.link(game); thin(game, HIDE_TRIS); paint(fine); paint(game)
    for o in (fine, game): o.data.attributes.new('piece', 'INT', 'POINT')
    one, mid = body.solids(); groups = {'Sculpt': [fine], 'Hide': [game], 'Wings': [], 'Glow': []}
    horns = body.sided(one) + body.sided(mid)[:len(mid)]
    for name, ps in (('Sculpt', horns), ('Hide', horns), ('Wings', body.sided(body.wing())), ('Glow', body.glow())):
        for i, p in enumerate(ps):
            o = mesh_object(f'{name}{i}', p.v, [list(map(int, q)) for q in p.f], [mats[p.mat]], None, srgb(p.col), p.aux); set_weights(o, p.w)
            if p.mat != 'membrane':
                clean(o, int(sum(len(q) - 2 for q in p.f) * SOLID_KEEP) if name == 'Hide' else None)
            if name in ('Sculpt', 'Hide'):
                o.data.attributes.new('piece', 'INT', 'POINT').data.foreach_set('value', np.full(len(o.data.vertices), i + 1, 'i'))
            groups[name].append(o)
    return {k: join(v, k) for k, v in groups.items()}


if __name__ == '__main__':                                    # model.py <work dir> [view ...]: a quick look, unbaked
    import sys, preview
    obs = build(); bpy.data.objects.remove(obs.pop('Sculpt')); print({k: sum(len(p.vertices) - 2 for p in o.data.polygons) for k, o in obs.items()})
    preview.lights(); bpy.ops.wm.save_as_mainfile(filepath=f'{sys.argv[1]}/look.blend')
    preview.VIEWS = {'front': ((0, -8.5, 1.7), (0, 0, 1.75), 45), 'quarter': ((4.6, -5.6, 1.7), (0, .2, 1.65), 45), 'face': ((.55, -2.0, 2.05), (0, -.35, 2.1), 50), 'back': ((-3.5, 7.5, 2.8), (0, .3, 1.7), 45), 'hand': ((1.6, -1.5, 1.2), (1.0, -.2, 1.15), 50), 'body': ((.9, -4.4, 1.6), (0, 0, 1.45), 45), 'feet': ((1.1, -2.0, .7), (.2, 0, .35), 45)}
    preview.shoot(f'{sys.argv[1]}/', sys.argv[2:] or ['front', 'body', 'face'], 720, 16)
