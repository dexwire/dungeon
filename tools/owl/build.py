"""Builds the hero end to end: build.py <work dir> <out.glb> [texture size] [--reuse]"""
import os, sys, time, bpy, numpy as np
import scene, anim

work, out = sys.argv[1], sys.argv[2]
SIZE = int(sys.argv[3]) if len(sys.argv) > 3 and sys.argv[3].isdigit() else 4096
T0 = time.time()
log = lambda *a: print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)


def active(ob):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob


def unwrap(ob):
    ob.data.uv_layers.new(name='UVMap') if not ob.data.uv_layers else None
    active(ob); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=np.radians(62), island_margin=.0006, area_weight=.3, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')


def bake(ob, name, kind, sock=None, size=SIZE, spp=1):
    """Bake one channel of every material on ob into a shared image."""
    im = bpy.data.images.new(f'{ob.name}_{name}', size, size, alpha=False, float_buffer=False)
    im.colorspace_settings.name = 'sRGB' if name == 'color' else 'Non-Color'
    undo = []
    for sl in ob.material_slots:
        t = sl.material.node_tree
        n = t.nodes.new('ShaderNodeTexImage'); n.image = im; t.nodes.active = n
        undo.append((t, n))
        if sock:
            o = next(q for q in t.nodes if q.type == 'OUTPUT_MATERIAL'); b = next(q for q in t.nodes if q.type == 'BSDF_PRINCIPLED')
            e = t.nodes.new('ShaderNodeEmission'); i = b.inputs[sock]
            if i.is_linked:
                t.links.new(i.links[0].from_socket, e.inputs[0])
            else:
                v = i.default_value; e.inputs[0].default_value = (v, v, v, 1) if isinstance(v, float) else v
            t.links.new(e.outputs[0], o.inputs[0]); undo.append((t, e))
    active(ob)
    bpy.context.scene.cycles.samples = spp
    bpy.ops.object.bake(type=kind, margin=6 if size > 2048 else 3)
    for sl in ob.material_slots:
        t = sl.material.node_tree
        t.links.new(next(q for q in t.nodes if q.type == 'BSDF_PRINCIPLED').outputs[0], next(q for q in t.nodes if q.type == 'OUTPUT_MATERIAL').inputs[0])
    for t, n in undo:
        t.nodes.remove(n)
    log('baked', im.name)
    return im


def pixels(im):
    a = np.empty(im.size[0] * im.size[1] * 4, 'f'); im.pixels.foreach_get(a)
    return a.reshape(im.size[1], im.size[0], 4)


def store(name, a, color):
    from PIL import Image
    p = f'{work}/{name}.png'
    Image.fromarray((np.clip(a[::-1, :, :3], 0, 1) * 255 + .5).astype(np.uint8)).save(p, compress_level=1)
    return scene.image(p, color)


def baked_material(ob):
    c = pixels(bake(ob, 'color', 'EMIT', 'Base Color')); r = pixels(bake(ob, 'rough', 'EMIT', 'Roughness', SIZE // 2)); m = pixels(bake(ob, 'metal', 'EMIT', 'Metallic', SIZE // 2))
    nrm = pixels(bake(ob, 'normal', 'NORMAL', spp=1)); ao = pixels(bake(ob, 'ao', 'AO', size=SIZE // 2, spp=8))
    orm = np.stack([ao[..., 0], r[..., 0], m[..., 0]], -1)
    from scipy.ndimage import gaussian_filter
    orm[..., 0] = gaussian_filter(orm[..., 0], .8)
    # let deep crevices darken direct light a little as well
    k = np.repeat(np.repeat(ao[..., :1], 2, 0), 2, 1); c = c[..., :3] * (.55 + .45 * np.clip(k * 1.25, 0, 1))
    ims = store(f'{ob.name}_color', c, True), store(f'{ob.name}_normal', nrm, False), store(f'{ob.name}_orm', orm, False)
    s = scene.Nodes(ob.name)
    a, n, o = (s.n('TexImage', image=i) for i in ims)
    sep = s.n('SeparateColor'); s.t.links.new(o.outputs[0], sep.inputs[0])
    nm = s.n('NormalMap'); s.put(nm.inputs[1], n.outputs[0])
    for k, v in (('Base Color', a.outputs[0]), ('Roughness', sep.outputs[1]), ('Metallic', sep.outputs[2]), ('Normal', nm.outputs[0])):
        s.put(s.bsdf.inputs[k], v)
    g = bpy.data.node_groups.get('glTF Material Output')
    if not g:
        g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree'); g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    q = s.n('Group'); q.node_tree = g; s.put(q.inputs[0], sep.outputs[0])
    ob.data.materials.clear(); ob.data.materials.append(s.m)
    ob.data.polygons.foreach_set('material_index', np.zeros(len(ob.data.polygons), 'i'))
    for n in ('Col', 'Aux'):
        ob.data.color_attributes.remove(ob.data.color_attributes[n])


def shade_feathers(obs):
    """Ray-cast occlusion into the feather vertex colours: dark at the roots, open at the tips."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    V, F, o = [], [], 0
    for ob in obs.values():
        me = ob.data; v = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', v)
        me.calc_loop_triangles(); f = np.empty(len(me.loop_triangles) * 3, 'i'); me.loop_triangles.foreach_get('vertices', f)
        V.append(v.reshape(-1, 3)); F.append(f.reshape(-1, 3) + o); o += len(me.vertices)
    tree = BVHTree.FromPolygons(np.concatenate(V).tolist(), np.concatenate(F).tolist(), all_triangles=True)
    me = obs['Feathers'].data; n = len(me.vertices)
    N = np.empty(len(me.loops) * 3, 'f'); me.corner_normals.foreach_get('vector', N); vi = np.empty(len(me.loops), 'i'); me.loops.foreach_get('vertex_index', vi)
    nrm = np.zeros((n, 3)); nrm[vi] = N.reshape(-1, 3)
    P = V[-1] + nrm * .005
    rs = np.random.RandomState(0); K = 14; R = .16
    ao = np.zeros(n)
    for _ in range(K):
        d = rs.normal(size=(n, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True); d += nrm * 1.02; d /= np.linalg.norm(d, axis=1, keepdims=True)
        ao += [1.0 if (h := tree.ray_cast(p, q, R)[3]) is None else h / R * .8 for p, q in zip(P.tolist(), d.tolist())]
    ao /= K
    c = np.empty(n * 4, 'f'); a = me.color_attributes['Col']; a.data.foreach_get('color', c); c = c.reshape(-1, 4)
    c[:, :3] *= (.26 + .84 * ao ** 1.15)[:, None]
    a.data.foreach_set('color', c.ravel()); me.color_attributes.active_color = a
    log('feather occlusion', round(float(ao.mean()), 3))


def prune_clips(path):
    """The exporter writes every bone into every clip. Keep only the bones a clip owns, so clips can be layered."""
    import json, struct
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + n]); rest = b[20 + n:]
    for a in j['animations']:
        own = set(anim.bone_set(anim.CLIPS[a['name']][2])); keep = []
        for c in a['channels']:
            node, prop = j['nodes'][c['target']['node']]['name'], c['target']['path']
            if node in own and (prop == 'rotation' or (prop == 'translation' and node == 'hips')):
                keep.append({**c, 'sampler': len(keep), '_s': a['samplers'][c['sampler']]})
        a['samplers'] = [c.pop('_s') for c in keep]; a['channels'] = keep
    t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    open(path, 'wb').write(b[:8] + struct.pack('<II', 20 + len(t) + len(rest), len(t)) + b'JSON' + t + rest)


for f, s in (('feather_color.png', 'feather_tex'), ('eye_color.png', 'eye_tex')):
    if not os.path.exists(f'{work}/{f}'):
        import subprocess
        subprocess.check_call([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), s + '.py'), work])
baked = f'{work}/baked.blend'
if '--reuse' in sys.argv:                        # keep the sculpt and textures, redo only rig, clips and export
    bpy.ops.wm.open_mainfile(filepath=baked)
    obs = {k: bpy.data.objects[k] for k in ('Outfit', 'Gear', 'Eyes', 'Gem', 'Feathers')}
else:
    obs = scene.build(work)
    log({k: sum(len(p.vertices) - 2 for p in o.data.polygons) for k, o in obs.items()})
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.use_denoising = False
    sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .35
    for o in obs.values():
        o.data.validate()
    shade_feathers(obs)
    for k in ('Outfit', 'Gear'):
        unwrap(obs[k]); log('unwrapped', k)
        baked_material(obs[k])
    bpy.ops.wm.save_as_mainfile(filepath=baked)
for k in ('Eyes', 'Gem'):                         # only the feathers carry vertex colour
    for n in ('Col', 'Aux'):
        if n in obs[k].data.color_attributes:
            obs[k].data.color_attributes.remove(obs[k].data.color_attributes[n])
rigob = anim.armature(); anim.bind(rigob, list(obs.values())); anim.bake_clips(rigob); log('animated')
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animation_mode='NLA_TRACKS', export_force_sampling=False, export_optimize_animation_size=True, export_def_bones=False,
                          export_vertex_color='ACTIVE', export_tangents=False, export_apply=False, export_all_influences=False, export_influence_nb=4)
prune_clips(out)
log('exported', os.path.getsize(out) // 1024, 'KB')
