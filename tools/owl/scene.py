"""Turns the generated parts into Blender objects with materials."""
import bpy, bmesh, numpy as np
import parts, plumage, rig
from util import V

GLOW = {'glow_ring': ((1, .26, .17), 2.4), 'glow_core': ((1, .03, .05), 2.0)}
srgb = lambda c: np.clip(c, 0, 4) ** 2.2
DECIMATE = {'skin': 15000, 'leather': 16000, 'cloth': 13000, 'scale': 9000}


def mesh_object(name, v, faces, mats, mat_idx, col, aux, uv=None, normals=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(v.tolist(), [], faces)
    for m in mats:
        me.materials.append(m)
    if mat_idx is not None:
        me.polygons.foreach_set('material_index', mat_idx)
    a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', np.c_[col, np.ones(len(col))].astype('f').ravel())
    if aux is not None:
        a = me.color_attributes.new('Aux', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.c_[aux, np.ones(len(col))].astype('f').ravel())
    if uv is not None:
        l = me.uv_layers.new(name='UVMap')
        vi = np.empty(len(me.loops), 'i'); me.loops.foreach_get('vertex_index', vi)
        l.data.foreach_set('uv', uv[vi].astype('f').ravel())
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    if normals is not None:
        me.normals_split_custom_set_from_vertices(normals.astype('f').tolist())
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def set_weights(ob, w):
    """w: bone -> per-vertex array; keeps the four strongest and normalises."""
    names = list(w)
    M = np.stack([w[k] for k in names], -1)
    if M.shape[1] > 4:
        cut = np.sort(M, -1)[:, -4][:, None]
        M = np.where(M >= cut, M, 0)
    M = M / np.maximum(M.sum(-1, keepdims=True), 1e-9)
    for i, k in enumerate(names):
        g = ob.vertex_groups.new(name=k)
        q = np.round(M[:, i], 3)
        for val in np.unique(q):
            if val > 0:
                g.add(np.nonzero(q == val)[0].tolist(), float(val), 'REPLACE')


def clean(ob, target=None):
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data); bm.free()
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if target and tris > target:
        m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = target / tris
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.modifier_apply(modifier='d')
    ob.data.set_sharp_from_angle(angle=np.radians(42))


def join(obs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    obs[0].name = obs[0].data.name = name
    return obs[0]


# ---------------------------------------------------------------- node materials
class Nodes:
    def __init__(s, name):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True
        s.t = s.m.node_tree; s.t.nodes.clear()
        s.out = s.n('OutputMaterial'); s.bsdf = s.n('BsdfPrincipled')
        s.t.links.new(s.bsdf.outputs[0], s.out.inputs[0])

    def n(s, kind, **kw):
        q = s.t.nodes.new('ShaderNode' + kind)
        for k, v in kw.items():
            setattr(q, k, v)
        return q

    def put(s, sock, v):
        if isinstance(v, bpy.types.NodeSocket):
            s.t.links.new(v, sock)
        else:
            sock.default_value = v

    def math(s, op, a, b=0.0, c=None):
        q = s.n('Math', operation=op); s.put(q.inputs[0], a); s.put(q.inputs[1], b)
        if c is not None:
            s.put(q.inputs[2], c)
        return q.outputs[0]

    def mix(s, f, a, b, mode='MIX'):
        q = s.n('MixRGB', blend_type=mode); s.put(q.inputs[0], f); s.put(q.inputs[1], a); s.put(q.inputs[2], b)
        return q.outputs[0]

    def ramp(s, x, a, b, lo=0.0, hi=1.0):
        q = s.n('MapRange', interpolation_type='SMOOTHSTEP')
        for i, v in enumerate((x, a, b, lo, hi)):
            s.put(q.inputs[i], v)
        return q.outputs[0]

    def noise(s, scale, detail=5, rough=.55, vec=None, dist=0.0):
        q = s.n('TexNoise'); q.inputs['Scale'].default_value = scale; q.inputs['Detail'].default_value = detail
        q.inputs['Roughness'].default_value = rough; q.inputs['Distortion'].default_value = dist
        s.put(q.inputs['Vector'], vec or s.pos)
        return q.outputs[0]

    def cells(s, scale, feature='DISTANCE_TO_EDGE', vec=None):
        q = s.n('TexVoronoi', feature=feature); q.inputs['Scale'].default_value = scale
        s.put(q.inputs['Vector'], vec or s.pos)
        return q.outputs[0]


def surface(kind):
    """Procedural PBR look, baked down to textures at export."""
    s = Nodes(kind); s.pos = s.n('TexCoord').outputs['Object']
    col = s.n('VertexColor', layer_name='Col').outputs[0]
    ax = s.n('SeparateColor'); s.t.links.new(s.n('VertexColor', layer_name='Aux').outputs[0], ax.inputs[0])
    wear, along, across = ax.outputs[:3]
    metal, h = 0.0, None
    big, mid, fine = s.noise(6, 6, .6), s.noise(28, 6, .62), s.noise(190, 3)
    if kind == 'leather':
        cr = s.cells(210); wr = s.noise(17, 7, .62, dist=1.2)
        c = s.mix(1, col, s.mix(big, (.42, .42, .48, 1), (1.65, 1.5, 1.4, 1)), 'MULTIPLY')
        sc = s.math('MULTIPLY', s.ramp(mid, .54, .72), s.ramp(big, .45, .62))
        c = s.mix(s.math('MULTIPLY', sc, .15), c, (.30, .20, .145, 1))
        c = s.mix(s.math('MULTIPLY', wear, s.ramp(mid, .30, .60, .35, .95)), c, (.36, .22, .14, 1))
        rg = s.ramp(mid, .3, .75, .72, .46)
        h = s.math('ADD', s.math('MULTIPLY', s.ramp(cr, 0, .12), .02), s.math('MULTIPLY', wr, 1.3)); h = s.math('ADD', h, s.math('MULTIPLY', mid, .12)); dist = .0034
    elif kind == 'cloth':
        w = s.n('TexWave', wave_type='BANDS', bands_direction='DIAGONAL'); w.inputs['Scale'].default_value = 160; w.inputs['Distortion'].default_value = 1.0; s.put(w.inputs['Vector'], s.pos)
        c = s.mix(1, col, s.mix(big, (.5, .5, .5, 1), (1.6, 1.5, 1.5, 1)), 'MULTIPLY'); rg = .88
        h = s.math('ADD', s.math('MULTIPLY', w.outputs[1], .14), s.math('MULTIPLY', mid, .4)); dist = .003
    elif kind == 'plate':                        # painted, weathered leather-metal feathers with engraved barbs
        ac = s.math('ABSOLUTE', s.math('SUBTRACT', across, .5))
        b = s.math('SUBTRACT', s.math('MULTIPLY', along, 6.0), s.math('MULTIPLY', ac, 7.0))
        g = s.math('ABSOLUTE', s.math('SINE', s.math('ADD', s.math('MULTIPLY', b, 3.1416), s.math('MULTIPLY', big, 2.0))))
        gr = s.ramp(g, 0, .16)
        shaft = s.ramp(ac, .022, .045)
        c = s.mix(1, col, s.mix(big, (.70, .70, .72, 1), (1.4, 1.35, 1.3, 1)), 'MULTIPLY')
        c = s.mix(s.math('MULTIPLY', s.math('SUBTRACT', 1, gr), .28), c, (.02, .015, .015, 1))
        sc = s.ramp(s.noise(60, 8, .7), .56, .66)
        c = s.mix(s.math('MULTIPLY', sc, .08), c, (.50, .42, .36, 1))
        c = s.mix(s.math('MULTIPLY', wear, s.ramp(mid, .28, .62, .15, .9)), c, (.62, .47, .38, 1))
        metal = s.math('ADD', .25, s.math('MULTIPLY', wear, .5)); rg = s.ramp(mid, .3, .7, .62, .36)
        h = s.math('ADD', s.math('MULTIPLY', gr, .16), s.math('MULTIPLY', shaft, .22)); h = s.math('ADD', h, s.math('MULTIPLY', mid, .22)); dist = .0035
    elif kind == 'metal':
        ao = s.n('AmbientOcclusion', samples=6); ao.inputs['Distance'].default_value = .015
        cav = s.ramp(ao.outputs[1], .35, .85, 1, 0)
        c = s.mix(1, col, s.mix(mid, (.55, .52, .50, 1), (1.7, 1.6, 1.5, 1)), 'MULTIPLY')
        c = s.mix(s.math('MULTIPLY', cav, .75), c, (.035, .028, .030, 1))
        c = s.mix(s.math('MULTIPLY', wear, s.ramp(mid, .35, .6, .1, .7)), c, (.95, .68, .42, 1))
        c = s.mix(s.math('MULTIPLY', s.ramp(s.noise(14, 6, .7), .56, .68), .35), c, (.06, .13, .13, 1))
        metal = s.math('SUBTRACT', 1.0, s.math('MULTIPLY', cav, .5)); rg = s.ramp(mid, .3, .7, .20, .48)
        h = s.math('ADD', s.math('MULTIPLY', mid, .3), s.math('MULTIPLY', fine, .02)); dist = .0022
    elif kind == 'skin':
        ce = s.cells(330); st = s.noise(55, 6, .7)
        c = s.mix(1, col, s.mix(mid, (.62, .52, .48, 1), (1.35, 1.32, 1.28, 1)), 'MULTIPLY')
        rg = s.ramp(st, .3, .7, .42, .62); h = s.math('ADD', s.math('MULTIPLY', s.ramp(ce, 0, .22), .06), s.math('MULTIPLY', st, .35)); dist = .0024
    elif kind == 'scale':
        ce = s.cells(105); r2 = s.ramp(ce, .0, .10)
        c = s.mix(1, col, s.mix(mid, (.5, .5, .5, 1), (1.6, 1.5, 1.5, 1)), 'MULTIPLY'); c = s.mix(s.math('MULTIPLY', s.math('SUBTRACT', 1, r2), .65), c, (.02, .018, .02, 1))
        rg = .42; h = s.math('ADD', s.math('MULTIPLY', r2, .8), s.math('MULTIPLY', mid, .4)); dist = .0035
    else:                                        # horn
        st = s.n('Mapping'); st.inputs['Scale'].default_value = (1, 1, .25); s.put(st.inputs[0], s.pos)
        q = s.noise(120, 5, .6, st.outputs[0])
        c = s.mix(1, col, s.mix(q, (.6, .6, .6, 1), (1.6, 1.6, 1.6, 1)), 'MULTIPLY'); rg = s.ramp(q, .3, .7, .16, .32); h = s.math('MULTIPLY', q, .5); dist = .0014
    bp = s.n('Bump'); bp.inputs['Strength'].default_value = 1; bp.inputs['Distance'].default_value = dist; s.put(bp.inputs['Height'], h)
    s.put(s.bsdf.inputs['Base Color'], c); s.put(s.bsdf.inputs['Roughness'], rg); s.put(s.bsdf.inputs['Metallic'], metal); s.put(s.bsdf.inputs['Normal'], bp.outputs[0])
    s.sock = dict(color=c, rough=rg, metal=metal)
    return s


def image(path, color=True):
    im = bpy.data.images.load(path, check_existing=True)
    im.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
    return im


def feather_material(tex):
    s = Nodes('Feathers')
    a = s.n('TexImage', image=image(f'{tex}/feather_color.png')); n = s.n('TexImage', image=image(f'{tex}/feather_normal.png', False)); r = s.n('TexImage', image=image(f'{tex}/feather_rough.png', False))
    sep = s.n('SeparateColor'); s.t.links.new(r.outputs[0], sep.inputs[0])
    s.put(s.bsdf.inputs['Base Color'], s.mix(1, a.outputs[0], s.n('VertexColor', layer_name='Col').outputs[0], 'MULTIPLY'))
    s.put(s.bsdf.inputs['Roughness'], sep.outputs[1])
    nm = s.n('NormalMap'); s.put(nm.inputs[1], n.outputs[0]); s.put(s.bsdf.inputs['Normal'], nm.outputs[0])
    s.put(s.bsdf.inputs['Alpha'], s.math('GREATER_THAN', a.outputs[1], .4))
    return s.m


def eye_material(tex):
    s = Nodes('Eyes'); a = s.n('TexImage', image=image(f'{tex}/eye_color.png')); e = s.n('TexImage', image=image(f'{tex}/eye_glow.png'))
    s.put(s.bsdf.inputs['Base Color'], a.outputs[0]); s.put(s.bsdf.inputs['Emission Color'], e.outputs[0])
    s.bsdf.inputs['Emission Strength'].default_value = 1.0; s.bsdf.inputs['Roughness'].default_value = .06
    return s.m


def glow_material(kind):
    s = Nodes({'glow_ring': 'GemRing', 'glow_core': 'GemCore'}[kind]); c, k = GLOW[kind]
    s.bsdf.inputs['Base Color'].default_value = (*[q * .5 for q in c], 1); s.bsdf.inputs['Emission Color'].default_value = (*c, 1)
    s.bsdf.inputs['Emission Strength'].default_value = k; s.bsdf.inputs['Roughness'].default_value = .15
    return s.m


def build(tex, only=None):
    """-> dict of objects: gear, cloth, feathers, eyes, gem."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = {}
    P = parts.everything(); pl, solids = plumage.everything(); P += solids
    groups = {'Outfit': [], 'Gear': [], 'Eyes': [], 'Gem': []}
    for i, p in enumerate(P):
        m = p.mat
        if m not in mats:
            mats[m] = eye_material(tex) if m == 'eye' else glow_material(m) if m in GLOW else surface(m).m
        ob = mesh_object(f'part{i}', p.v, [list(map(int, f)) for f in p.f], [mats[m]], None, srgb(p.col), p.aux, p.uv)
        set_weights(ob, p.w or {'chest': np.ones(len(p.v))})
        big = len(p.f) > 20000
        clean(ob, DECIMATE.get(m) if big else None)
        groups['Eyes' if m == 'eye' else 'Gem' if m in GLOW else 'Outfit' if m in ('cloth', 'leather') and not (big and m == 'leather' and p.v[:, 0].min() < -.4 and p.v[:, 0].max() < 0) else 'Gear'].append(ob)
    obs = {k: join(v, k) for k, v in groups.items()}
    f = mesh_object('Feathers', np.concatenate(pl.v), np.concatenate(pl.f).tolist(), [feather_material(tex)], None, srgb(np.concatenate(pl.c) * 1.16), None, np.concatenate(pl.uv), np.concatenate(pl.n))
    bag = {}
    for vi, b in enumerate(pl.bones):
        for n, w in b:
            if w > 0:
                bag.setdefault((n, round(w, 3)), []).append(vi)
    for (n, w), idx in bag.items():
        (f.vertex_groups.get(n) or f.vertex_groups.new(name=n)).add(idx, w, 'REPLACE')
    obs['Feathers'] = f
    return obs
